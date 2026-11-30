const pageSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Public CMS slugs match the API contract. Preview is a reserved service route. */
export function contentPagePath(slug: string): string | null {
  if (slug.length > 255 || !pageSlug.test(slug) || slug === 'preview')
    return null
  return slug === 'home' ? '/' : `/${slug}`
}

export function canonicalPath(value: unknown): string | null {
  if (
    typeof value !== 'string' ||
    value.length > 1024 ||
    !value.startsWith('/')
  )
    return null
  if (value === '/') return value

  const segments = value.slice(1).split('/')
  return ['preview', 'cart', 'checkout', 'home'].includes(segments[0]!) ||
    segments.some((segment) => !pageSlug.test(segment))
    ? null
    : value
}

export function siteOrigin(value: string): string {
  const url = new URL(value)
  if (!['https:', 'http:'].includes(url.protocol))
    throw new Error('Invalid site URL')
  return url.origin
}

export function categoryPath(slug: string): string {
  return `/category/${encodeURIComponent(slug)}`
}

export function collectionPath(brandSlug: string, slug: string): string {
  return `/collection/${encodeURIComponent(brandSlug)}/${encodeURIComponent(slug)}`
}
