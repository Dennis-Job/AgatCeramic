import {
  canonicalPath,
  categoryPath,
  collectionPath,
  contentPagePath,
  siteOrigin,
} from '../../shared/utils/pageUrls'
import { catalogRobots } from '../../shared/utils/robots'

interface PageSummary {
  slug: string
  brand_slug?: string
  is_indexable?: boolean
  published_at?: string | null
  canonical_path?: string | null
  robots?: string | null
}

interface PageCollection {
  data: PageSummary[]
  meta: { current_page: number; last_page: number }
}

const pathsOutsideCms = new Set([
  '/cart',
  '/checkout',
  '/personal-data',
  '/privacy-policy',
])

function escapeXml(value: string): string {
  return value.replace(
    /[<>&"']/g,
    (character) =>
      ({
        '<': '&lt;',
        '>': '&gt;',
        '&': '&amp;',
        '"': '&quot;',
        "'": '&apos;',
      })[character]!,
  )
}

function validSlug(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 255 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
  )
}

function catalogEntryPath(
  resource: 'catalog' | 'categories' | 'brands' | 'collections',
  entry: PageSummary,
): string | null {
  const { slug, brand_slug: brand } = entry
  if (!validSlug(slug)) return null
  if (resource === 'collections')
    return validSlug(brand) ? collectionPath(brand, slug) : null
  if (resource === 'categories') return categoryPath(slug)
  return `${resource === 'brands' ? '/brand/' : '/products/'}${slug}`
}

export default defineEventHandler(async (event) => {
  // Publication and indexing can change at any time. Never serve a stale/partial list.
  setHeader(event, 'Cache-Control', 'no-store')
  try {
    const config = useRuntimeConfig(event)
    const origin = siteOrigin(
      config.public.siteUrl || getRequestURL(event).origin,
    )
    const base = config.apiBaseInternal || config.public.apiBase
    const entries = new Map<string, string>()
    let hasPublishedCatalogSettings = false
    for (const resource of [
      'pages',
      'catalog',
      'categories',
      'brands',
      'collections',
    ] as const) {
      const endpoint = new URL(
        resource,
        base.endsWith('/') ? base : `${base}/`,
      ).toString()
      let lastPage = 1
      for (let page = 1; page <= lastPage; page++) {
        const response = await $fetch<PageCollection>(endpoint, {
          query: { page },
          retry: 0,
          timeout: 10_000,
        })
        if (
          !Array.isArray(response?.data) ||
          response.meta?.current_page !== page ||
          !Number.isInteger(response.meta?.last_page) ||
          response.meta.last_page < page ||
          response.meta.last_page > 10_000 ||
          (page > 1 && response.meta.last_page !== lastPage)
        )
          throw new Error('Invalid sitemap collection')
        lastPage = response.meta.last_page
        for (const entry of response.data) {
          if (!entry || typeof entry.slug !== 'string')
            throw new Error('Invalid sitemap summary')
          const path =
            resource === 'pages'
              ? contentPagePath(entry.slug)
              : catalogEntryPath(resource, entry)
          if (path === '/catalog') hasPublishedCatalogSettings = true
          if (
            !path ||
            (resource === 'pages' &&
              (entry.is_indexable === false || pathsOutsideCms.has(path)))
          )
            continue
          if (
            resource === 'catalog' ||
            resource === 'categories' ||
            resource === 'brands'
          ) {
            if (catalogRobots(entry.robots)?.startsWith('noindex,')) continue
            const preferredPath = canonicalPath(entry.canonical_path)
            if (preferredPath && preferredPath !== path) continue
          }
          const url = new URL(path, origin).toString()
          const lastmod =
            resource === 'pages' &&
            typeof entry.published_at === 'string' &&
            Number.isFinite(Date.parse(entry.published_at))
              ? `<lastmod>${escapeXml(entry.published_at)}</lastmod>`
              : ''
          entries.set(url, `<url><loc>${escapeXml(url)}</loc>${lastmod}</url>`)
        }
      }
    }
    // The catalog has its own public route even when its CMS page is unpublished.
    if (!hasPublishedCatalogSettings) {
      const url = new URL('/catalog', origin).toString()
      entries.set(url, `<url><loc>${escapeXml(url)}</loc></url>`)
    }
    setHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...entries.values()].join('')}</urlset>`
  } catch {
    throw createError({
      statusCode: 503,
      statusMessage: 'Sitemap temporarily unavailable',
    })
  }
})
