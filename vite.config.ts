import { defineConfig } from 'vite'
import solid from '@solidjs/vite-plugin'
import { installViewer } from './server/viewer.ts'

export default defineConfig({
  plugins: [
    solid(),
    {
      name: 'local-storyboards',
      configureServer: installViewer,
      configurePreviewServer: installViewer,
    },
  ],
  server: {
    host: '127.0.0.1',
    watch: { ignored: ['**/boards/**'] },
  },
  preview: { host: '127.0.0.1' },
})
