import { apiData, apiFetch } from '../../../services/api'
import {
  loadAllPages,
  withPage,
  type PaginatedResponse,
} from '../../../services/pagination'
import type { Media } from '../../media/types/media.types'
import type {
  SeoAiDraft,
  SeoEntity,
  SeoEntityDetail,
  SeoEntityType,
  SeoMetadataFields,
} from '../types/seo.types'
import { seoImageUrl } from '../utils/seoImageUrl'

const path = '/admin/seo-metadata'

export async function listSeoEntities(
  type: SeoEntityType,
  page: number,
  search: string,
): Promise<PaginatedResponse<SeoEntity>> {
  const query = new URLSearchParams()
  if (search) query.set('search', search)
  withPage(query, { page, perPage: 25 })
  const response = await apiFetch(`${path}/${type}?${query}`, {
    errorMessage: 'Не удалось загрузить список.',
  })
  return (await response.json()) as PaginatedResponse<SeoEntity>
}

export function getSeoMetadata(
  type: SeoEntityType,
  id: number,
  signal: AbortSignal,
) {
  return apiData<SeoEntityDetail>(`${path}/${type}/${id}`, {
    signal,
    errorMessage: 'Не удалось загрузить SEO-метаданные.',
  })
}

export function saveSeoMetadata(
  type: SeoEntityType,
  id: number,
  fields: SeoMetadataFields,
) {
  return apiData<SeoEntityDetail>(`${path}/${type}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fields),
    errorMessage: 'Не удалось сохранить SEO-метаданные.',
  })
}

export function getSeoAiDraftsAvailability(signal: AbortSignal) {
  return apiData<{ available: boolean }>(`${path}/ai-drafts`, { signal })
}

export function generateSeoAiDrafts(
  type: SeoEntityType,
  id: number,
  signal: AbortSignal,
) {
  return apiData<{ variants: SeoAiDraft[] }>(
    `${path}/${type}/${id}/ai-drafts`,
    {
      method: 'POST',
      signal,
      errorMessage: 'Не удалось сгенерировать черновики SEO.',
    },
  )
}

export function listSeoImages(): Promise<Media[]> {
  return loadAllPages(async (request) => {
    const query = new URLSearchParams()
    withPage(query, request)
    const response = await apiFetch(`${path}/images?${query}`, {
      errorMessage: 'Не удалось загрузить публичные изображения.',
    })
    const page = (await response.json()) as PaginatedResponse<Media>
    return {
      ...page,
      data: page.data.map((item) => ({
        ...item,
        url: seoImageUrl(item.url) ?? '',
        thumbnail_url: seoImageUrl(item.thumbnail_url),
      })),
    }
  })
}
