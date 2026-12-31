import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  getContactStatuses,
  getContactStatusCounts,
  assignContact,
  updateContactStatus,
} from '../src/features/contacts/services/contacts'

const fetch = vi.fn<typeof globalThis.fetch>()
beforeEach(() => {
  fetch.mockReset()
  vi.stubGlobal('fetch', fetch)
})
afterEach(() => vi.unstubAllGlobals())

function requestedPath(index = 0) {
  return new URL(String(fetch.mock.calls[index]?.[0]), window.location.origin)
    .pathname
}

test('the contacts workspace loads allowed transitions through the additive workflow endpoint', async () => {
  const statuses = [
    {
      code: 'new',
      name: 'Новое',
      is_terminal: false,
      allowed_transitions: ['processing', 'rejected'],
    },
  ]
  fetch.mockResolvedValueOnce(new Response(JSON.stringify({ data: statuses })))
  await expect(getContactStatuses()).resolves.toEqual(statuses)
  expect(fetch).toHaveBeenCalledOnce()
  expect(requestedPath()).toBe('/api/v1/admin/contact-workflow')
})

test('loads global status counts through a separate unfiltered endpoint', async () => {
  const counts = { new: 9, processing: 4, awaiting_client: 2 }
  fetch.mockResolvedValueOnce(new Response(JSON.stringify({ data: counts })))
  await expect(getContactStatusCounts()).resolves.toEqual(counts)
  expect(fetch).toHaveBeenCalledOnce()
  expect(requestedPath()).toBe('/api/v1/admin/contact-request-counts')
})

test('a status update completes only after its successful response body is received', async () => {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const response = new Response(
    new ReadableStream<Uint8Array>({
      start(value) {
        controller = value
      },
    }),
  )
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
  fetch.mockResolvedValueOnce(response)
  let completed = false
  const update = updateContactStatus(17, 'processing').then(() => {
    completed = true
  })
  try {
    await vi.waitFor(() => expect(response.bodyUsed).toBe(true))
    expect(completed).toBe(false)
    expect(requestedPath(1)).toBe('/api/v1/admin/contact-requests/17/status')
  } finally {
    controller.enqueue(
      new TextEncoder().encode('{"data":{"status":"processing"}}'),
    )
    controller.close()
  }
  await update
  expect(completed).toBe(true)
})

test('a failed status response stream rejects the update instead of reporting success', async () => {
  const failure = new Error('Response transfer failed')
  const response = new Response(
    new ReadableStream({
      start(controller) {
        controller.error(failure)
      },
    }),
  )
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
  fetch.mockResolvedValueOnce(response)

  await expect(updateContactStatus(17, 'processing')).rejects.toBe(failure)
})

test('assignment updates accept a successful empty 204 response', async () => {
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))

  await expect(assignContact(17, null)).resolves.toBeUndefined()
  expect(requestedPath(1)).toBe('/api/v1/admin/contact-requests/17/assignee')
  expect(fetch.mock.calls[1]?.[1]).toMatchObject({
    method: 'PATCH',
    body: JSON.stringify({ assignee_id: null }),
  })
})
