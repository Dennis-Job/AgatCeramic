import { afterEach, expect, test, vi } from 'vitest'
import { getOrders } from '../src/features/orders/services/orders'

afterEach(() => vi.unstubAllGlobals())

test('requests the compact order page with the current filters and abort signal', async () => {
  const page = {
    data: [],
    meta: { current_page: 2, last_page: 2, per_page: 5, total: 6 },
  }
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json(page))
  vi.stubGlobal('fetch', fetch)
  const { signal } = new AbortController()

  await expect(
    getOrders(
      {
        search: '+7 (999) 000-00-00',
        statuses: ['new', 'processing'],
        payment_status: 'not_paid',
        unassigned: true,
      },
      { page: 2, perPage: 5 },
      signal,
    ),
  ).resolves.toEqual(page)

  expect(fetch).toHaveBeenCalledOnce()
  const [input, init] = fetch.mock.calls[0]!
  const url = new URL(String(input), window.location.origin)
  expect(url.pathname).toBe('/api/v1/admin/order-summaries')
  expect([...url.searchParams]).toEqual([
    ['search', '+7 (999) 000-00-00'],
    ['statuses[]', 'new'],
    ['statuses[]', 'processing'],
    ['payment_status', 'not_paid'],
    ['unassigned', '1'],
    ['page', '2'],
    ['per_page', '5'],
  ])
  expect(init?.signal).toBe(signal)
})
