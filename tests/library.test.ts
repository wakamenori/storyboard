import assert from 'node:assert/strict'
import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { mediaFile, readLibrary } from '../server/library.ts'

test('readable projects survive a broken sibling, and filenames are local and versioned', async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'storyboard-')))
  t.after(async () => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, '日本語 テスト', 'art'), { recursive: true })
  await mkdir(join(root, 'broken'))
  await writeFile(join(root, 'broken', 'board.json'), '{')
  const path = join(root, '日本語 テスト')
  await writeFile(
    join(path, 'board.json'),
    JSON.stringify({
      title: '試作',
      cuts: [
        { id: 'a', image: 'art/a b%.png' },
        { id: 'b', image: 'missing.png' },
      ],
    }),
  )
  await writeFile(join(path, 'art/a b%.png'), 'v1')
  const [bad, good] = await readLibrary(root)
  assert.ok('error' in bad)
  assert.ok('media' in good)
  assert.equal(good.media['missing.png'], null)
  const previous = good.media['art/a b%.png']
  assert.ok(previous?.includes('art/a%20b%25.png?v='))
  await writeFile(join(path, 'art/a b%.png'), 'version2')
  const [, updated] = await readLibrary(root)
  assert.ok('media' in updated)
  assert.notEqual(updated.media['art/a b%.png'], previous)
  await symlink(join(root, 'broken', 'board.json'), join(path, 'external.png'))
  assert.equal(await mediaFile(root, '日本語 テスト', 'external.png'), undefined)
  assert.equal(await mediaFile(root, '日本語 テスト', '../broken/board.json'), undefined)
  assert.equal(await mediaFile(root, '..', 'board.json'), undefined)
})
