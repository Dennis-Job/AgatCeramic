import { apiData, apiFetch } from '../../../services/api'
import {
  withPage,
  type PageRequest,
  type PaginatedResponse,
} from '../../../services/pagination'
import type { Media } from '../types/media.types'

export async function getMedia(
  kind?: Media['kind'],
  request: PageRequest & { search?: string; signal?: AbortSignal } = {},
): Promise<PaginatedResponse<Media>> {
  const query = new URLSearchParams()
  if (kind) query.set('kind', kind)
  if (request.search) query.set('search', request.search)
  withPage(query, request)
  const response = await apiFetch(
    `/admin/media${query.size ? `?${query}` : ''}`,
    { signal: request.signal },
  )
  return (await response.json()) as PaginatedResponse<Media>
}

export function getMediaById(id: number, signal: AbortSignal): Promise<Media> {
  return apiData<Media>(`/admin/media/${id}`, { signal })
}

export async function uploadMedia(
  file: File,
  kind: Media['kind'],
  title: string,
  alt: string,
): Promise<Media> {
  const body = new FormData()
  body.set('file', file)
  body.set('kind', kind)
  body.set('title', title)
  if (kind === 'image') body.set('alt', alt)
  const response = await apiFetch('/admin/media', { method: 'POST', body })
  return ((await response.json()) as { data: Media }).data
}

export async function updateMedia(
  id: number,
  payload: { title: string; alt: string | null },
): Promise<Media> {
  const response = await apiFetch(`/admin/media/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return ((await response.json()) as { data: Media }).data
}

export async function deleteMedia(id: number): Promise<void> {
  await apiFetch(`/admin/media/${id}`, { method: 'DELETE' })
}
