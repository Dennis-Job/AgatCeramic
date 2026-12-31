import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { test as base, type Page } from '../e2e/fixtures'

type DevServer = { url: string; outsideFile: string }

function observeRequests(page: Page) {
  const started = performance.now()
  const pending = new Set<string>()
  const events: object[] = []
  page.on('request', (request) => pending.add(request.url()))
  page.on('response', (response) => {
    events.push({
      url: response.url(),
      status: response.status(),
      elapsedMs: Math.round(performance.now() - started),
    })
  })
  page.on('requestfinished', (request) => pending.delete(request.url()))
  page.on('requestfailed', (request) => {
    pending.delete(request.url())
    events.push({ url: request.url(), failure: request.failure() })
  })
  return () => ({ events, pending: [...pending] })
}

export const test = base.extend<{ devServer: DevServer }>({
  devServer: async ({ page }, use, testInfo) => {
    const directory = await mkdtemp(join(tmpdir(), 'admin-dev-'))
    const outsideFile = join(directory, 'outside.txt')
    const network = observeRequests(page)
    let server: Awaited<ReturnType<typeof createServer>> | undefined
    try {
      await writeFile(outsideFile, 'Admin dev filesystem boundary canary')
      server = await createServer({
        cacheDir: join(directory, 'cache'),
        server: { host: '127.0.0.1', port: 0, strictPort: true, open: false },
      })
      await server.listen()
      const address = server.httpServer?.address()
      if (!address || typeof address === 'string')
        throw new Error('Vite did not open a TCP port')
      await use({ url: `http://127.0.0.1:${address.port}`, outsideFile })
    } finally {
      try {
        const path = testInfo.outputPath('dev-network.json')
        await writeFile(path, JSON.stringify(network(), null, 2))
        await testInfo.attach('dev-network.json', {
          path,
          contentType: 'application/json',
        })
      } finally {
        try {
          await server?.close()
        } finally {
          await rm(directory, { recursive: true, force: true })
        }
      }
    }
  },
})

export { expect } from '../e2e/fixtures'
