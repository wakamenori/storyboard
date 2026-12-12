import { mkdirSync, realpathSync } from 'node:fs'
import { stat, readFile, readdir, realpath } from 'node:fs/promises'
import { join, sep } from 'node:path'
import type { Entry } from '../src/board.ts'
import { boardSchema } from './schema.ts'

export function libraryRoot() {
  if (process.env.STORYBOARD_DIR) return realpathSync(process.env.STORYBOARD_DIR)
  mkdirSync('boards', { recursive: true })
  return realpathSync('boards')
}

const types: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.opus': 'audio/ogg',
  '.ogg': 'audio/ogg',
}

export async function mediaFile(root: string, key: string, file: string) {
  const dir = join(root, key)
  const path = join(dir, file)
  if (
    !key ||
    key.startsWith('.') ||
    key.includes('/') ||
    key.includes('\\') ||
    !file ||
    file.split('/').some((s) => !s || s.startsWith('.') || s.includes('\\'))
  )
    return
  // Never follow a symlink into a different board or a folder outside of the library.
  const resolved = await realpath(path).catch(() => null)
  if (!resolved?.startsWith(dir + sep)) return
  const info = await stat(resolved, { bigint: true }).catch(() => null)
  if (!info?.isFile()) return
  return { file: resolved, tag: info.mtimeNs.toString(36) + '-' + info.size.toString(36) }
}

async function readBoard(root: string, key: string): Promise<Entry | undefined> {
  try {
    const file = await mediaFile(root, key, 'board.json')
    if (!file) return
    const parsed = boardSchema.safeParse(JSON.parse(await readFile(file.file, 'utf8')))
    if (!parsed.success) {
      const error = parsed.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join(' / ')
      return { key, error }
    }
    const board = parsed.data
    const assets = new Map<string, string>()
    for (const cut of board.cuts) if (cut.image) assets.set(cut.image, 'image/')
    for (const clip of board.audio) if (clip.src) assets.set(clip.src, 'audio/')
    const media = Object.fromEntries(
      await Promise.all(
        [...assets].map(async ([asset, kind]) => {
          const info = await mediaFile(root, key, asset)
          const encoded = [key, ...asset.split('/')].map(encodeURIComponent).join('/')
          const available = info && contentType(info.file)?.startsWith(kind)
          return [asset, available ? `/_media/${encoded}?v=${info.tag}` : null] as const
        }),
      ),
    )
    return { key, board, media }
  } catch (error) {
    return {
      key,
      error:
        error instanceof SyntaxError ? 'JSON の書式を確認してください。' : 'ファイルを読み込めません。',
    }
  }
}

export function contentType(path: string) {
  return types[path.slice(path.lastIndexOf('.')).toLowerCase()]
}

export async function readLibrary(root: string) {
  const folders = await readdir(root, { withFileTypes: true })
  const items = folders
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => d.name)
    .sort()
    .map((key) => readBoard(root, key))
  return (await Promise.all(items)).filter((item): item is Entry => !!item)
}
