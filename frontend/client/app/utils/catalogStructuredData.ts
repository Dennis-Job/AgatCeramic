export const schemaContext = 'https://schema.org'

export function canPublishCatalogStructuredData(
  pageUrl: string,
  canonical: string | undefined,
  robots: string,
): boolean {
  return canonical === pageUrl && !robots.startsWith('noindex,')
}

export function catalogJsonLdScript(data: object) {
  return {
    key: 'catalog-structured-data',
    type: 'application/ld+json' as const,
    // Script elements parse raw text even when the MIME type is JSON.
    textContent: JSON.stringify(data).replace(/</g, '\\u003c'),
  }
}
