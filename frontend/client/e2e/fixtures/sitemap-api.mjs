function page(slug, is_indexable = true, published_at = null) {
  return { kind: 'pages', slug, is_indexable, published_at }
}

function catalogEntry(kind, slug, canonical_path = null, robots = null) {
  return { kind, slug, canonical_path, robots }
}

export function handleSitemap(response, url, scenario) {
  if (url.pathname !== '/api/v1/seo/sitemap') return false
  const send = (data, status = 200) => {
    response.statusCode = status
    response.end(JSON.stringify({ data }))
    return true
  }
  if (scenario === 'sitemap-error') return send(null, 503)
  if (scenario === 'sitemap-rate-limited') return send(null, 429)
  if (scenario === 'sitemap-malformed') return send({})
  if (scenario === 'sitemap-paginated') {
    response.end(
      JSON.stringify({
        data: [page('only-first-page')],
        meta: { last_page: 2 },
      }),
    )
    return true
  }
  if (scenario === 'sitemap-bad-robots')
    return send([catalogEntry('catalog', 'unverified', null, 'no-index')])
  if (scenario === 'sitemap-bad-date')
    return send([page('unverified', true, 'not-a-date')])
  if (scenario === 'sitemap-bad-row')
    return send([page('before-error'), { kind: 'categories', slug: null }])
  if (scenario === 'sitemap-unknown-kind')
    return send([page('before-error'), { kind: 'unknown', slug: 'unverified' }])
  if (scenario === 'sitemap-empty') return send([])

  const data = [
    page('home', true, '2026-10-19T10:00:00Z'),
    page('delivery', true, '2026-10-18T10:00:00Z'),
    page('hidden-page', false),
    page('legacy-page'),
    page('published-address'),
    page('preview'),
    page('//evil.example'),
  ]
  if (['indexable', 'noindex'].includes(scenario))
    data.push(page('catalog', scenario === 'indexable'))
  if (scenario === 'sitemap-new-publication') data.push(page('just-published'))
  if (scenario === 'sitemap-cms-route-collisions')
    data.push(
      ...['cart', 'checkout', 'personal-data', 'privacy-policy'].map((slug) =>
        page(slug),
      ),
    )
  if (scenario === 'sitemap-collections')
    data.push(
      ...[
        ['test-brand', 'test-collection'],
        ['atlas', 'stone'],
        ['beta', 'stone'],
        ['atlas', 'empty-series'],
      ].map(([brand_slug, slug]) => ({
        kind: 'collections',
        slug,
        brand_slug,
      })),
    )

  if (scenario === 'sitemap-categories')
    data.push(
      catalogEntry('categories', 'materials'),
      catalogEntry('categories', 'tile', '/category/tile'),
      catalogEntry('categories', 'mosaic', '/category/tile'),
      catalogEntry('categories', 'plumbing', '/category/unlisted'),
      catalogEntry('categories', 'tile', '/category/tile'),
      catalogEntry('categories', 'bath', '//external.example'),
      catalogEntry('categories', 'showers'),
      catalogEntry('categories', 'Invalid-Category'),
    )
  data.push(
    catalogEntry(
      'brands',
      'atlas',
      scenario === 'standalone-managed-seo' ? '/brand/beta' : null,
      scenario === 'standalone-managed-robots' ? 'index,nofollow' : null,
    ),
    catalogEntry('brands', 'empty'),
    catalogEntry(
      'brands',
      'beta',
      null,
      scenario === 'standalone-managed-robots' ? 'noindex,nofollow' : null,
    ),
  )

  if (scenario === 'standalone-managed-seo')
    data.push(
      catalogEntry('catalog', 'product-1', '/products/product-2'),
      catalogEntry('catalog', 'product-2', '/products/product-2'),
      catalogEntry('catalog', 'invalid-target', '//external.example'),
      catalogEntry('catalog', 'unlisted-target', '/unlisted-target'),
    )
  else if (scenario === 'standalone-managed-robots')
    data.push(
      catalogEntry('catalog', 'product-1', null, 'noindex,follow'),
      catalogEntry('catalog', 'product-2'),
      catalogEntry('categories', 'tile', null, 'noindex,nofollow'),
      catalogEntry('categories', 'bath', null, 'index,follow'),
    )
  else {
    const products =
      scenario === 'sitemap-products'
        ? [
            'tile-one',
            'tile-one',
            '../unsafe',
            '//evil.example',
            'UPPER',
            'tile-two',
          ]
        : ['test', 'test']
    data.push(...products.map((slug) => catalogEntry('catalog', slug)))
  }
  return send(data)
}
