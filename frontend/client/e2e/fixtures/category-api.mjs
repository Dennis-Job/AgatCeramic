// Public category profiles and sitemap summaries, independent of the development DB.
const categories = [
  {
    id: 1,
    name: 'Материалы',
    slug: 'materials',
    description: 'Материалы для пола и стен.',
    image_url: '/images/home/materials.webp',
  },
  { id: 2, name: 'Плитка', slug: 'tile' },
  { id: 3, name: 'Мозаика', slug: 'mosaic' },
  { id: 4, name: 'Сантехника', slug: 'plumbing' },
  { id: 5, name: 'Ванны', slug: 'bath' },
  { id: 6, name: 'Душевые кабины', slug: 'showers' },
  { id: 7, name: 'Керамогранит', slug: 'porcelain' },
].map((item) => ({ description: null, image_url: null, ...item }))

const canonicalPaths = {
  tile: '/category/tile',
  mosaic: '/category/tile',
  plumbing: '/category/unlisted',
  bath: '//external.example',
}

const robotsOverrides = { tile: 'noindex,nofollow', bath: 'index,follow' }

export function handleCategories(response, url, scenario) {
  const match = url.pathname.match(/^\/api\/v1\/categories(?:\/([^/]+))?$/)
  if (!match) return false
  const send = (body, status = 200) => {
    response.statusCode = status
    response.end(JSON.stringify(body))
    return true
  }
  if (match[1]) {
    if (scenario === 'standalone-category-pages-error') return send({}, 503)
    const category = categories.find(({ slug }) => slug === match[1])
    if (!category) return send({}, 404)
    if (scenario === 'standalone-managed-robots')
      return send({
        data: { ...category, seo: { robots: robotsOverrides[category.slug] } },
      })
    return send({
      data: {
        ...category,
        seo:
          scenario === 'standalone-category-pages-managed' &&
          category.slug === 'mosaic'
            ? {
                title: 'Мозаика для интерьера',
                description: 'Метаописание мозаики из настроек.',
                og_title: 'Мозаика для соцсетей',
                og_description: 'Описание мозаики для соцсетей.',
                og_image_url: '/images/home/materials.webp',
                canonical_path: '/category/tile',
              }
            : null,
      },
    })
  }
  const page = Number(url.searchParams.get('page') || 1)
  if (scenario === 'standalone-managed-robots')
    return send({
      data: categories
        .slice(page === 1 ? 0 : 4, page === 1 ? 4 : undefined)
        .map((category) => ({
          ...category,
          robots: robotsOverrides[category.slug],
        })),
      meta: { current_page: page, last_page: 2 },
    })
  if (scenario === 'sitemap-categories-page-error' && page === 2)
    return send({}, 503)
  if (scenario === 'sitemap-categories-malformed' && page === 2)
    return send({
      data: [{ slug: null }],
      meta: { current_page: 2, last_page: 2 },
    })
  const included = scenario.startsWith('sitemap-categories')
  const items = !included
    ? []
    : page === 1
      ? [categories[0], categories[1], categories[2], categories[3]]
      : [
          categories[1],
          categories[4],
          categories[5],
          { slug: 'Invalid-Category' },
        ]
  return send({
    data: items.map((item) => ({
      ...item,
      canonical_path: canonicalPaths[item.slug] || null,
    })),
    meta: { current_page: page, last_page: included ? 2 : 1 },
  })
}
