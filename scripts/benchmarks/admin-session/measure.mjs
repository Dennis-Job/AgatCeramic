import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const requireAdmin = createRequire(
  new URL('../../../frontend/admin/package.json', import.meta.url),
)
const { chromium } = requireAdmin('playwright')
const { rolldown } = requireAdmin('rolldown')
const [container, backendPort, browserPort, rounds] = process.argv.slice(2)
const password = process.env.ADMIN_BENCHMARK_PASSWORD
assert(
  container &&
    /^\d+$/.test(backendPort) &&
    /^\d+$/.test(browserPort) &&
    /^[1-6]$/.test(rounds) &&
    password,
  'Expected the benchmark container, two loopback ports, 1–6 rounds and fixture password',
)
assert.notEqual(
  backendPort,
  browserPort,
  'Use distinct origins so Chromium exercises token validation',
)
const apiOrigin = `http://127.0.0.1:${backendPort}`
const browserOrigin = `http://127.0.0.1:${browserPort}`

const fixture = (action) =>
  execFileSync(
    'docker',
    ['exec', container, 'php', '/benchmark/fixture.php', action],
    {
      encoding: 'utf8',
    },
  ).trim()
const brand = `/admin/brands/${fixture('seed')}`
assert.match(brand, /^\/admin\/brands\/\d+$/)

const bundle = await rolldown({
  input: fileURLToPath(
    new URL('../../../frontend/admin/src/services/api.ts', import.meta.url),
  ),
  transform: {
    define: {
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(
        `${apiOrigin}/api/v1`,
      ),
    },
  },
})
const {
  output: [{ code }],
} = await bundle.generate({ format: 'es' })
await bundle.close()

const web = createServer((request, response) => {
  const module = request.url === '/api.js'
  response.setHeader('Content-Type', module ? 'text/javascript' : 'text/html')
  response.end(
    module
      ? code
      : '<!doctype html><meta charset="utf-8"><title>Admin session benchmark</title>',
  )
})
await new Promise((resolve, reject) => {
  web.once('error', reject)
  web.listen(Number(browserPort), '127.0.0.1', resolve)
})

async function openSession(browser, user) {
  const page = await browser.newPage()
  await page.goto(browserOrigin)
  await page.evaluate(
    async ({ brand, apiOrigin }) => {
      const { apiFetch } = await import('/api.js')
      const current = async (path, method, data) => {
        try {
          const response = await apiFetch(path, {
            method,
            ...(data && {
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data),
            }),
          })
          return {
            status: response.status,
            data: response.status === 200 ? (await response.json()).data : null,
          }
        } catch (error) {
          return { status: error.status, code: error.code }
        }
      }

      // Measure cookie reuse with all original server middleware enabled and one mutation.
      const reuse = async (description) => {
        const xsrf = document.cookie
          .split('; ')
          .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
        if (!xsrf)
          throw new Error('Expected the browser to have an XSRF cookie')
        const response = await fetch(`${apiOrigin}/api/v1${brand}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-XSRF-TOKEN': decodeURIComponent(
              xsrf.slice('XSRF-TOKEN='.length),
            ),
          },
          body: JSON.stringify({ description }),
        })
        const body = await response.json()
        return {
          status: response.status,
          data: body.data,
          code: body.error?.code,
        }
      }
      window.benchmark = { current, reuse }
    },
    { brand, apiOrigin },
  )
  await login(page, user)
  return page
}

const current = (page, path, method = 'GET', data) =>
  page.evaluate(
    ({ path, method, data }) => window.benchmark.current(path, method, data),
    { path, method, data },
  )

async function login(page, user) {
  assert.equal(
    (
      await current(page, '/admin/auth/login', 'POST', {
        email: `${user}@example.test`,
        password,
      })
    ).status,
    204,
    `Login for synthetic account ${user}`,
  )
}

const write = (page, mode, description) =>
  mode === 'current'
    ? current(page, brand, 'PATCH', { description })
    : page.evaluate(
        (description) => window.benchmark.reuse(description),
        description,
      )

const percentile = (values, fraction) =>
  Number(
    values
      .toSorted((a, b) => a - b)
      [Math.ceil(values.length * fraction) - 1].toFixed(3),
  )

async function measure(page) {
  const network = await page.context().newCDPSession(page)
  await network.send('Network.enable')
  let observed
  let preflights = 0
  network.on('Network.requestWillBeSent', ({ request }) => {
    if (request.url.startsWith(`${apiOrigin}/`) && request.method === 'OPTIONS')
      preflights++
  })
  page.on('response', (response) => {
    const metrics = response.headers()['x-admin-benchmark']
    if (metrics && response.url().startsWith(`${apiOrigin}/`)) {
      observed?.push({
        method: response.request().method(),
        status: response.status(),
        ...JSON.parse(metrics),
      })
    }
  })
  const modes = ['read', 'current', 'reuse']
  const patterns = {
    read: ['GET'],
    current: ['GET', 'PATCH'],
    reuse: ['PATCH'],
  }
  const samples = Object.fromEntries(modes.map((mode) => [mode, []]))
  for (let round = -1; round < Number(rounds); round++) {
    const order = round % 2 === 0 ? modes : modes.toReversed()
    for (const mode of order) {
      const optionsBefore = preflights
      for (let step = 0; step < (round < 0 ? 3 : 10); step++) {
        observed = []
        const description = `${mode}-${round}-${step}`
        const start = performance.now()
        const result =
          mode === 'read'
            ? await current(page, brand)
            : await write(page, mode, description)
        const ms = performance.now() - start
        assert.equal(result.status, 200, `${mode} result`)
        if (mode !== 'read') assert.equal(result.data.description, description)
        assert.deepEqual(
          observed.map(({ method }) => method),
          patterns[mode],
        )
        assert.equal(
          observed.reduce((count, row) => count + row.activeReads, 0),
          1,
        )
        if (round >= 0) samples[mode].push({ ms, observed, preflights: 0 })
      }
      if (round >= 0)
        samples[mode].at(-1).preflights = preflights - optionsBefore
    }
  }
  observed = undefined
  await network.detach()

  return Object.fromEntries(
    Object.entries(samples).map(([mode, runs]) => {
      const timings = runs.map(({ ms }) => ms)
      const totals = {}
      for (const row of runs.flatMap(({ observed }) => observed)) {
        const label = `${row.method} ${row.status}`
        const sum = (totals[label] ??= {
          http: 0,
          sql: 0,
          sqlMs: 0,
          userReads: 0,
          activeReads: 0,
          activeMs: 0,
        })
        sum.http++
        for (const field of [
          'sql',
          'sqlMs',
          'userReads',
          'activeReads',
          'activeMs',
        ])
          sum[field] += row[field]
      }
      return [
        mode,
        {
          actions: runs.length,
          preflights: runs.reduce((count, run) => count + run.preflights, 0),
          p50Ms: percentile(timings, 0.5),
          p95Ms: percentile(timings, 0.95),
          requests: totals,
        },
      ]
    }),
  )
}

async function verifySessions(browser, first) {
  const account = (page) => current(page, '/admin/auth/me')
  const before = (await account(first)).data.id
  assert.equal((await current(first, '/admin/auth/logout', 'POST')).status, 204)
  assert.equal((await account(first)).status, 401)
  await login(first, 'second')
  const second = (await account(first)).data
  assert.notEqual(second.id, before)
  assert.equal(second.name, 'second')
  const profile = await current(first, '/admin/auth/me', 'PATCH', {
    name: 'Updated second',
  })
  assert.equal(profile.data.id, second.id)
  assert.equal(profile.data.name, 'Updated second')
  assert.equal((await account(first)).data.id, second.id)
  assert.equal((await write(first, 'reuse', 'changed by second')).status, 200)
  assert.equal(
    Number(JSON.parse(fixture('snapshot')).lastActor),
    Number(second.id),
  )

  const beforeDeniedWrites = fixture('snapshot')
  const outcomes = {}
  for (const [user, mode, expected] of [
    ['expired', 'current', 401],
    ['expired', 'reuse', 419],
    ['revoked', 'current', 401],
    ['revoked', 'reuse', 419],
    ['blocked', 'current', 403],
    ['blocked-reuse', 'reuse', 403],
  ]) {
    const page = await openSession(browser, user)
    fixture(user)
    const result = await write(page, mode, 'must remain unchanged')
    assert.equal(result.status, expected, `${user}/${mode}`)
    assert.equal((await account(page)).status, expected === 403 ? 403 : 401)
    const outcome = (outcomes[expected === 403 ? 'blocked' : user] ??= {})
    outcome[mode] = result.status
    await page.context().close()
  }
  assert.equal(
    fixture('snapshot'),
    beforeDeniedWrites,
    'Denied writes must leave data and audit unchanged',
  )
  return {
    switch: '401 after logout, then 200 under the second account',
    ...outcomes,
  }
}

let browser
try {
  browser = await chromium.launch()
  const page = await openSession(browser, 'first')
  const samples = await measure(page)
  const sessions = await verifySessions(browser, page)
  console.log(JSON.stringify({ samples, sessions }, null, 2))
} finally {
  await browser?.close()
  web.close()
}
