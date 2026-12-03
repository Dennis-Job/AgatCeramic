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

const sitemapResources = [
  'pages',
  'catalog',
  'categories',
  'brands',
  'collections',
] as const
type SitemapResource = (typeof sitemapResources)[number]
type SitemapEntries = Map<string, string>

const pendingScans = new Map<string, Promise<SitemapEntries>>()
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

function sitemapPath(
  resource: SitemapResource,
  entry: PageSummary,
): string | null {
  const { slug, brand_slug: brand } = entry
  if (resource === 'pages') return contentPagePath(slug)
  if (!validSlug(slug)) return null
  if (resource === 'collections')
    return validSlug(brand) ? collectionPath(brand, slug) : null
  if (resource === 'categories') return categoryPath(slug)
  return `${resource === 'brands' ? '/brand/' : '/products/'}${slug}`
}

async function* readResourcePages(base: string, resource: SitemapResource) {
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
    yield response.data
  }
}

async function scanSitemap(base: string): Promise<SitemapEntries> {
  const entries: SitemapEntries = new Map()
  let hasPublishedCatalogSettings = false
  for (const resource of sitemapResources) {
    for await (const page of readResourcePages(base, resource)) {
      for (const entry of page) {
        if (!entry || typeof entry.slug !== 'string')
          throw new Error('Invalid sitemap summary')
        const path = sitemapPath(resource, entry)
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
        const lastmod =
          resource === 'pages' &&
          typeof entry.published_at === 'string' &&
          Number.isFinite(Date.parse(entry.published_at))
            ? entry.published_at
            : ''
        entries.set(path, lastmod)
      }
    }
  }
  // The catalog has its own public route even when its CMS page is unpublished.
  if (!hasPublishedCatalogSettings) entries.set('/catalog', '')
  return entries
}

function getSitemapEntries(base: string): Promise<SitemapEntries> {
  const pending = pendingScans.get(base)
  if (pending) return pending
  // Share work during the scan only. Each subsequent scan rechecks publication and indexing.
  const scan = scanSitemap(base).finally(() => pendingScans.delete(base))
  pendingScans.set(base, scan)
  return scan
}

function renderSitemap(entries: SitemapEntries, origin: string): string {
  const urls = Array.from(entries, ([path, publishedAt]) => {
    const url = escapeXml(new URL(path, origin).toString())
    const lastmod = publishedAt
      ? `<lastmod>${escapeXml(publishedAt)}</lastmod>`
      : ''
    return `<url><loc>${url}</loc>${lastmod}</url>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`
}

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  try {
    const config = useRuntimeConfig(event)
    const origin = siteOrigin(
      config.public.siteUrl || getRequestURL(event).origin,
    )
    const entries = await getSitemapEntries(
      config.apiBaseInternal || config.public.apiBase,
    )
    setHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
    return renderSitemap(entries, origin)
  } catch {
    throw createError({
      statusCode: 503,
      statusMessage: 'Sitemap temporarily unavailable',
    })
  }
})
