import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { Agent, get } from 'node:http'
import { setImmediate } from 'node:timers/promises'
import test from 'node:test'

function read(url, agent) {
  return new Promise((resolve, reject) => {
    const request = get(url, { agent }, (response) => {
      response.resume()
      response.on('end', () =>
        resolve({
          status: response.statusCode,
          connection: response.headers.connection,
          reused: request.reusedSocket,
        }),
      )
      response.on('error', reject)
    })
    request.on('error', reject)
  })
}

test(
  'scenario control closes connections while ordinary API responses retain keep-alive',
  { timeout: 10000 },
  async (t) => {
    const child = fork(new URL('./mock-api.mjs', import.meta.url), {
      env: { ...process.env, CLIENT_TEST_API_PORT: '0' },
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    })
    t.after(async () => {
      if (child.exitCode !== null || child.signalCode !== null) return
      const exited = once(child, 'exit')
      child.kill()
      await exited
    })
    const { port } = await Promise.race([
      once(child, 'message').then(([message]) => message),
      once(child, 'exit').then(([code]) => {
        throw new Error(`Mock API exited before listening: ${code}`)
      }),
    ])
    const agent = new Agent({ keepAlive: true, maxSockets: 1 })
    t.after(() => agent.destroy())
    const origin = `http://127.0.0.1:${port}`
    const first = await read(`${origin}/__scenario?name=long-navigation`, agent)
    await setImmediate()
    const second = await read(`${origin}/__scenario?name=max-navigation`, agent)
    assert.equal(first.status, 200)
    assert.equal(second.status, 200)
    assert.equal(first.connection, 'close')
    assert.equal(second.connection, 'close')
    assert.equal(first.reused, false)
    assert.equal(second.reused, false)

    await read(`${origin}/api/v1/home-page`, agent)
    await setImmediate()
    const ordinary = await read(`${origin}/api/v1/home-page`, agent)
    assert.equal(ordinary.status, 200)
    assert.equal(ordinary.connection, 'keep-alive')
    assert.equal(ordinary.reused, true)
  },
)
