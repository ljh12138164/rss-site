import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { configDefaults, defineConfig } from 'vitest/config'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  test: {
    environment: 'node',
    passWithNoTests: true,
    exclude: [...configDefaults.exclude, '**/.next/**']
  },
  resolve: { alias: { '@': rootDir } }
})
