import { defineConfig } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const library = resolve('.tmp/tests/boards')
mkdirSync(library, { recursive: true })

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 20_000,
  use: {
    baseURL: 'http://127.0.0.1:5187',
    viewport: { width: 1280, height: 800 },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run build && vite preview --port 5187 --strictPort',
    env: { STORYBOARD_DIR: library },
    url: 'http://127.0.0.1:5187/',
    reuseExistingServer: false,
  },
})
