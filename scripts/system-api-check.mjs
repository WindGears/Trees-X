import { request, expect } from '@playwright/test'
import { readDemoConfig } from './demo/config.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
const base = 'http://127.0.0.1:5184'
const config = readDemoConfig()
const client = await request.newContext({
  baseURL: base,
  extraHTTPHeaders: { Origin: base, 'Sec-Fetch-Site': 'same-origin' },
})
const report = { passed: false, checks: [] }
await mkdir('artifacts/system-integration', { recursive: true })
async function login() {
  const csrf = await (await client.get('/api/v1/admin/session/csrf')).json()
  const response = await client.post('/api/v1/admin/session/login', {
    headers: { [csrf.headerName]: csrf.token },
    form: {
      username: config.env.TREES_ADMIN_USERNAME ?? 'admin',
      password: config.env.TREES_ADMIN_PASSWORD ?? '123456',
    },
  })
  expect(response.status()).toBe(200)
}
try {
  expect((await client.get('/api/v1/admin/overview')).status()).toBe(401)
  expect((await client.get('/api/v1/admin/products/typewriter-study/health')).status()).toBe(401)
  await login()
  const before = await (await client.get('/api/v1/admin/overview')).json()
  const responses = await Promise.all(
    Array.from({ length: 8 }, () =>
      client.post('/api/v1/explorations', {
        data: { productSlug: 'piano-cfx', type: 'view', referenceId: 'perspective' },
      }),
    ),
  )
  expect(responses.map((r) => r.status())).toEqual(Array(8).fill(204))
  const after = await (await client.get('/api/v1/admin/overview')).json()
  expect(after.totals.views).toBe(before.totals.views + 8)
  report.before = before.totals
  report.after = after.totals
  report.checks.push(
    'Eight concurrent same-origin JSON events atomically increment MySQL totals by exactly eight.',
  )
  report.health = []
  for (const slug of ['typewriter-study', 'piano-cfx', 'reventon']) {
    const response = await client.get(`/api/v1/admin/products/${slug}/health`)
    expect(response.status()).toBe(200)
    const health = await response.json()
    expect(health.slug).toBe(slug)
    expect(health.checks).toHaveLength(6)
    const facts = await (await client.get(`/api/v1/products/${slug}/facts`)).json()
    expect(facts).toEqual(health.facts)
    report.health.push(health)
  }
  const forbidden = await client.post('/api/v1/explorations', {
    headers: { Origin: 'http://foreign.invalid', 'Sec-Fetch-Site': 'cross-site' },
    data: { productSlug: 'piano-cfx', type: 'view', referenceId: 'perspective' },
  })
  expect(forbidden.status()).toBe(403)
  expect(
    (
      await client.post('/api/v1/explorations', {
        data: { productSlug: 'piano-cfx', type: 'part', referenceId: 'not-a-part' },
      })
    ).status(),
  ).toBe(400)
  const unchanged = await (await client.get('/api/v1/admin/overview')).json()
  expect(unchanged.totals).toEqual(after.totals)
  report.checks.push(
    'Health/facts use real metadata and assets; cross-origin and invalid-reference writes are rejected without incrementing counters.',
  )
  report.passed = true
} catch (error) {
  report.failure = error.stack
  process.exitCode = 1
} finally {
  await writeFile('artifacts/system-integration/api-report.json', JSON.stringify(report, null, 2))
  await client.dispose()
  console.log(
    JSON.stringify(
      { passed: report.passed, checks: report.checks, failure: report.failure },
      null,
      2,
    ),
  )
}
