import {
  canonicalPath,
  categoryPath,
  collectionPath,
  contentPagePath,
  siteOrigin,
} from '../../shared/utils/pageUrls'
import { catalogRobots } from '../../shared/utils/robots'

type SitemapEntry = { slug: string } & (
  | { kind: 'pages'; is_indexable: boolean; published_at: string | null }
  | { kind: 'collections'; brand_slug: string }
  | {
      kind: 'catalog' | 'categories' | 'brands'
      canonical_path: string | null
      robots: ReturnType<typeof catalogRobots>
    }
)
type SitemapEntries = Map<string, string>

const pendingReads = new Map<string, Promise<SitemapEntries>>()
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

function sitemapPath(entry: SitemapEntry): string | null {
  const { kind, slug } = entry
  if (kind === 'pages') return contentPagePath(slug)
  if (!validSlug(slug)) return null
  if (kind === 'collections')
    return validSlug(entry.brand_slug)
      ? collectionPath(entry.brand_slug, slug)
      : null
  if (kind === 'categories') return categoryPath(slug)
  return `${kind === 'brands' ? '/brand/' : '/products/'}${slug}`
}

function validSummary(entry: SitemapEntry): boolean {
  if (!entry || typeof entry.slug !== 'string') return false
  const nullableString = (value: unknown) =>
    value === null || typeof value === 'string'
  switch (entry.kind) {
    case 'pages':
      return (
        typeof entry.is_indexable === 'boolean' &&
        (entry.published_at === null ||
          (typeof entry.published_at === 'string' &&
            Number.isFinite(Date.parse(entry.published_at))))
      )
    case 'collections':
      return typeof entry.brand_slug === 'string'
    case 'catalog':
    case 'categories':
    case 'brands':
      return (
        nullableString(entry.canonical_path) &&
        (entry.robots === null || catalogRobots(entry.robots) !== null)
      )
    default:
      return false
  }
}

async function readSitemap(base: string): Promise<SitemapEntries> {
  const endpoint = new URL(
    'seo/sitemap',
    base.endsWith('/') ? base : `${base}/`,
  )
  const response = await $fetch<{ data: SitemapEntry[] }>(endpoint.toString(), {
    retry: 0,
    timeout: 10_000,
  })
  if (!Array.isArray(response?.data) || Object.keys(response).length !== 1)
    throw new Error('Invalid sitemap collection')

  const entries: SitemapEntries = new Map()
  let hasPublishedCatalogSettings = false
  for (const entry of response.data) {
    if (!validSummary(entry)) throw new Error('Invalid sitemap summary')
    const path = sitemapPath(entry)
    if (!path) continue
    let lastmod = ''
    if (entry.kind === 'pages') {
      if (path === '/catalog') hasPublishedCatalogSettings = true
      if (!entry.is_indexable || pathsOutsideCms.has(path)) continue
      lastmod = entry.published_at ?? ''
    } else if (entry.kind !== 'collections') {
      if (entry.robots?.startsWith('noindex,')) continue
      const preferredPath = canonicalPath(entry.canonical_path)
      if (preferredPath && preferredPath !== path) continue
    }
    entries.set(path, lastmod)
  }
  // The catalog has its own public route even when its CMS page is unpublished.
  if (!hasPublishedCatalogSettings) entries.set('/catalog', '')
  return entries
}

function getSitemapEntries(base: string): Promise<SitemapEntries> {
  const pending = pendingReads.get(base)
  if (pending) return pending
  // Share only the pending request so a later one reads current publication and indexing.
  const read = readSitemap(base).finally(() => pendingReads.delete(base))
  pendingReads.set(base, read)
  return read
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
