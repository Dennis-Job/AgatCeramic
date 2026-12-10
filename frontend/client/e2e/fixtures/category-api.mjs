// Public category profiles, independent of the development DB.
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
  return send({
    data: [],
    meta: { current_page: page, last_page: 1 },
  })
}
