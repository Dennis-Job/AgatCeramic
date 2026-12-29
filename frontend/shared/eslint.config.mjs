import { resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

// npm run lint starts in Admin: frontend/admin on the host, /app in Compose.
export default (
  await import(pathToFileURL(resolve(process.cwd(), 'eslint.config.js')).href)
).default
