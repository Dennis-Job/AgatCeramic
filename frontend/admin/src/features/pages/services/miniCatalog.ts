import { apiFetch } from '../../../services/api'
import { withPage, type PaginatedResponse } from '../../../services/pagination'
import type { ProductUnit } from '../../products/types/product.types'

export type MiniCatalogProduct = {
  id: number
  name: string
  sku: string
  price: string | null
  unit: ProductUnit
  image_url: string | null
  image_alt: string | null
}

const endpoint = '/admin/content/catalog-products'

export async function searchMiniCatalogProducts(search: string, page: number) {
  const query = new URLSearchParams({ search })
  withPage(query, { page, perPage: 10 })
  const response = await apiFetch(`${endpoint}?${query}`, {
    errorMessage: 'Не удалось найти товары. Повторите поиск.',
  })
  return response.json() as Promise<PaginatedResponse<MiniCatalogProduct>>
}

export async function getMiniCatalogProducts(
  ids: number[],
  signal: AbortSignal,
) {
  const batches: Promise<Response>[] = []
  for (let offset = 0; offset < ids.length; offset += 100) {
    const query = new URLSearchParams()
    ids
      .slice(offset, offset + 100)
      .forEach((id) => query.append('ids[]', String(id)))
    batches.push(
      apiFetch(`${endpoint}?${query}`, {
        signal,
        errorMessage: 'Не удалось загрузить товары подборки.',
      }),
    )
  }
  const groups = await Promise.all(
    batches.map(
      async (response) =>
        (
          (await (
            await response
          ).json()) as PaginatedResponse<MiniCatalogProduct>
        ).data,
    ),
  )
  return groups.flat()
}
