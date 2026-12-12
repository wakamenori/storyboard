import { createReadStream, watch } from 'node:fs'
import type { ServerResponse } from 'node:http'
import type { PreviewServer, ViteDevServer } from 'vite'
import { contentType, libraryRoot, mediaFile, readLibrary } from './library.ts'

export function installViewer(server: ViteDevServer | PreviewServer) {
  const root = libraryRoot()
  const viewers = new Set<ServerResponse>()
  let timer: NodeJS.Timeout
  let sequence = 0

  async function send(receiver?: ServerResponse) {
    const current = sequence
    try {
      const entries = await readLibrary(root)
      if (current !== sequence) return
      const message = 'data: ' + JSON.stringify(entries) + '\n\n'
      if (receiver) receiver.write(message)
      else for (const viewer of viewers) viewer.write(message)
    } catch {
      for (const viewer of viewers) viewer.end()
    }
  }

  const watcher = watch(root, { recursive: true }, () => {
    sequence++
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (viewers.size) void send()
    }, 120)
  })
  server.httpServer?.once('close', () => {
    clearTimeout(timer)
    watcher.close()
  })

  server.middlewares.use(async (req, res, next) => {
    const path = req.url?.split('?')[0] ?? ''
    if (path !== '/_boards' && !path.startsWith('/_media/')) return next()
    if (req.method !== 'GET') {
      res.writeHead(405).end()
      return
    }
    if (path === '/_boards') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store',
        'X-Accel-Buffering': 'no',
      })
      res.write('retry: 1200\n\n')
      viewers.add(res)
      res.once('close', () => viewers.delete(res))
      await send(res)
      return
    }
    try {
      const [key, ...parts] = path.slice('/_media/'.length).split('/').map(decodeURIComponent)
      const media = await mediaFile(root, key, parts.join('/'))
      const type = media && contentType(media.file)
      if (media && type) {
        res.writeHead(200, {
          'Content-Type': type,
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        })
        createReadStream(media.file)
          .on('error', () => res.destroy())
          .pipe(res)
        return
      }
    } catch {
      // Malformed URI or a file disappearing during an edit.
    }
    res.writeHead(404).end()
  })
}
