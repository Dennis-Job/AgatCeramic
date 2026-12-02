export const schemaContext = 'https://schema.org'

export function canPublishStructuredData(
  pageUrl: string,
  canonical: string | undefined,
  robots: string,
): boolean {
  return (
    canonical === pageUrl &&
    !robots.split(',').some((directive) => directive.trim() === 'noindex')
  )
}

export function jsonLdScript(data: object) {
  return {
    key: 'page-structured-data',
    type: 'application/ld+json' as const,
    // Script elements parse raw text even when the MIME type is JSON.
    textContent: JSON.stringify(data).replace(/</g, '\\u003c'),
  }
}
