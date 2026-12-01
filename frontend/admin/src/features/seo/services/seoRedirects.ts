import { apiData, apiFetch } from '../../../services/api'
import type { PaginatedResponse } from '../../../services/pagination'
import type { SeoRedirect, SeoRedirectPaths } from '../types/seoRedirects.types'

const path = '/admin/seo/redirects'

export async function listSeoRedirects(page: number) {
  const response = await apiFetch(`${path}?page=${page}`, {
    errorMessage: 'Не удалось загрузить редиректы.',
  })
  return (await response.json()) as PaginatedResponse<SeoRedirect>
}

export function saveSeoRedirect(id: number | null, paths: SeoRedirectPaths) {
  return apiData<SeoRedirect>(id === null ? path : `${path}/${id}`, {
    method: id === null ? 'POST' : 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(paths),
    errorMessage: 'Не удалось сохранить редирект.',
  })
}

export function deleteSeoRedirect(id: number) {
  return apiFetch(`${path}/${id}`, {
    method: 'DELETE',
    errorMessage: 'Не удалось удалить редирект.',
  })
}
