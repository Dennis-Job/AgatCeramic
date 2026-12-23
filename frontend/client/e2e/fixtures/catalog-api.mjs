// Synthetic standalone-catalog contract; never reads the development database.
export function handleCatalog(request, response, url, scenario) {
  if (!scenario.startsWith('standalone-')) return false
  const send = (body, status = 200) => {
    response.statusCode = status
    response.end(JSON.stringify(body))
    return true
  }
  if (url.pathname === '/api/v1/pages/catalog') {
    if (scenario === 'standalone-missing') return send({}, 404)
    if (scenario === 'standalone-cms-error') return send({}, 503)
    return send({
      data: {
        title: 'Каталог материалов',
        slug: 'catalog',
        body: '',
        blocks: [],
        is_indexable: scenario !== 'standalone-noindex',
        seo: {
          title: 'Каталог материалов',
          description: 'Подберите материал',
          og_image_url: null,
        },
      },
    })
  }
  const isFilterOptions = url.pathname === '/api/v1/catalog/filter-options'
  if (url.pathname !== '/api/v1/catalog' && !isFilterOptions) return false
  if (scenario === 'standalone-error') return send({}, 503)
  if (
    !isFilterOptions &&
    url.searchParams.has('sort') &&
    !['name_asc', 'name_desc', 'price_asc', 'price_desc', 'newest'].includes(
      url.searchParams.get('sort'),
    )
  )
    return send({}, 422)
  const categoryScenario = scenario.startsWith('standalone-category-pages')
  if (
    scenario === 'standalone-category-pages-products-error' &&
    url.searchParams.has('include_filters')
  )
    return send({}, 503)
  if (
    scenario === 'standalone-managed-seo' &&
    !isFilterOptions &&
    !url.searchParams.has('include_filters')
  )
    return send({
      data: [
        { slug: 'product-1', canonical_path: '/products/product-2' },
        { slug: 'product-2', canonical_path: '/products/product-2' },
        { slug: 'invalid-target', canonical_path: '//external.example' },
        { slug: 'unlisted-target', canonical_path: '/unlisted-target' },
      ],
      meta: { current_page: 1, last_page: 1 },
    })
  if (
    scenario === 'standalone-managed-robots' &&
    !isFilterOptions &&
    !url.searchParams.has('include_filters')
  )
    return send({
      data: [
        { slug: 'product-1', robots: 'noindex,follow' },
        { slug: 'product-2', robots: null },
      ],
      meta: { current_page: 1, last_page: 1 },
    })
  const collectionPagination = scenario === 'standalone-collection-pagination'
  const collectionScenario =
    scenario === 'standalone-collection-scope' || collectionPagination
  const scopedCategoryScenario =
    collectionScenario ||
    scenario === 'standalone-brand-scope' ||
    categoryScenario
  let attributes = {}
  try {
    attributes = JSON.parse(url.searchParams.get('attributes') || '{}')
  } catch {
    return send({}, 422)
  }
  const category = url.searchParams.get('category') || ''
  if (
    Object.keys(attributes).some(
      (id) =>
        !(
          category === 'tile' &&
          ['1', '2', '3', '4', '5', '6', '7', '8'].includes(id)
        ) && !(category === 'bath' && id === '9'),
    )
  )
    return send({}, 422)
  const categories = [
    { id: 1, parent_id: null, slug: 'materials', name: 'Материалы' },
    { id: 2, parent_id: 1, slug: 'tile', name: 'Плитка' },
    { id: 3, parent_id: null, slug: 'mosaic', name: 'Мозаика' },
    { id: 4, parent_id: null, slug: 'plumbing', name: 'Сантехника' },
    { id: 5, parent_id: 4, slug: 'bath', name: 'Ванны' },
    { id: 6, parent_id: 4, slug: 'showers', name: 'Душевые кабины' },
    { id: 7, parent_id: 4, slug: 'sinks', name: 'Раковины' },
    { id: 8, parent_id: 4, slug: 'mixers', name: 'Смесители' },
    { id: 9, parent_id: 4, slug: 'toilets', name: 'Унитазы' },
  ]
  if (scenario === 'standalone-category-dropdowns') {
    categories.push({
      id: 10,
      parent_id: 5,
      slug: 'corner-baths',
      name: 'Угловые ванны',
    })
    for (let index = 0; index < 30; index++)
      categories.push({
        id: 100 + index,
        parent_id: 4,
        slug: `new-category-${index}`,
        name:
          index === 0
            ? 'Новая дочерняя категория с очень длинным русским названием сантехнических принадлежностей'
            : `Новая категория ${index}`,
      })
  }
  const definitions = [
    'select',
    'multiselect',
    'boolean',
    'integer',
    'decimal',
    'date',
    'string',
    'text',
  ].map((type, index) => ({
    id: index + 1,
    type,
    name: [
      'Цвет',
      'Поверхность',
      'Морозостойкость',
      'Длина',
      'Толщина',
      'Дата выпуска',
      'Рисунок',
      'Описание',
    ][index],
    slug: 'attr-' + index,
    unit: type === 'integer' || type === 'decimal' ? 'мм' : null,
    options:
      type === 'boolean'
        ? [
            { value: 'true', label: 'Да' },
            { value: 'false', label: 'Нет' },
          ]
        : [
            { value: 'gray', label: 'Серый' },
            { value: 'white', label: 'Белый' },
          ],
  }))
  const actualChoices = {
    integer: ['0', '600', '800'],
    decimal: ['0.5', '1.25'],
    date: ['2026-01-01', '2026-12-31'],
    string: ['камень'],
    text: ['матовая'],
  }
  for (const definition of definitions) {
    const values = actualChoices[definition.type]
    if (values)
      definition.options = values.map((value) => ({ value, label: value }))
  }
  const longDescription = 'Гладкая поверхность с подробным описанием. '.repeat(
    8,
  )
  if (scenario === 'standalone-attribute-values') {
    definitions[2].options = [{ value: 'true', label: 'Да' }]
    definitions[6].name = 'Ширина шва'
    definitions[6].slug = 'shirina-shva'
    definitions[6].unit = 'мм'
    definitions[6].options = ['1–6', '1–10', '2–20'].map((value) => ({
      value,
      label: value,
    }))
    definitions[7].options = ['матовая', longDescription].map((value) => ({
      value,
      label: value,
    }))
  }
  if (scenario === 'standalone-sizes-colors') {
    definitions[0].slug = 'tsvet'
    definitions[0].options = [
      { value: '#FFFFFF', label: 'Белый' },
      { value: '#EFDFCE', label: 'Песочный' },
      { value: '#808080', label: 'Серый' },
    ]
    definitions[6].slug = 'razmer'
    definitions[6].name = 'Размер'
    definitions[6].unit = 'мм'
    definitions[6].options = ['300×300', '300×3000', '600×300', '900×900'].map(
      (value) => ({ value, label: value }),
    )
    definitions.splice(7, 1)
    definitions.splice(1, 5)
  }
  let products = Array.from({ length: 27 }, (_, i) => ({
    id: i + 1,
    slug: 'tile-' + (i + 1),
    name:
      (category === 'bath' ? 'Ванна ' : 'Плитка ') +
      String(i + 1).padStart(2, '0'),
    description: null,
    price: i === 26 ? null : String(100 + i * 10),
    old_price: null,
    unit: 'square_meter',
    in_stock: i % 2 === 0,
    is_on_sale: scenario === 'standalone-sale' && i % 3 === 0,
    image_url: null,
    image_alt: '',
    category: categories[1],
    brand: { id: 1, name: 'Atlas', slug: 'atlas' },
  }))
  const brands = [
    { id: 1, slug: 'atlas', name: 'Atlas' },
    { id: 2, slug: 'empty', name: 'Другой бренд' },
    { id: 3, slug: 'beta', name: 'Beta' },
  ]
  if (scopedCategoryScenario && !collectionPagination) {
    products = products
      .slice(0, collectionScenario ? 6 : 5)
      .map((product, index) => ({
        ...product,
        price: String((index + 1) * 100),
        name:
          index < 2
            ? `Плитка ${String(index + 1).padStart(2, '0')}`
            : index === 2
              ? 'Мозаика 01'
              : `Ванна ${String(index - 2).padStart(2, '0')}`,
        category:
          index < 2
            ? categories[1]
            : index === 2
              ? categories[2]
              : categories[4],
        brand: index < 3 || index === 5 ? brands[0] : brands[2],
      }))
  }
  const brandSlug = url.searchParams.get('brand') || ''
  const collectionSlug = url.searchParams.get('collection_slug')
  if (collectionSlug && (!brandSlug || url.searchParams.has('collection')))
    return send({}, 422)
  const selectedBrand = brands.find((brand) => brand.slug === brandSlug) || null
  const brandProducts = brandSlug
    ? products.filter((product) => product.brand.slug === brandSlug)
    : products
  const navigationProducts =
    collectionScenario && collectionSlug
      ? brandProducts.filter(
          (p) =>
            (p.id === (collectionPagination ? 27 : 6) ? 'other' : 'stone') ===
            collectionSlug,
        )
      : brandProducts
  const descendants = (id) => {
    const ids = new Set([id])
    for (const child of categories) {
      if (ids.has(child.parent_id)) ids.add(child.id)
    }
    return ids
  }
  const navigationCategories = categories.map((item) => ({
    ...item,
    product_count: navigationProducts.filter((product) =>
      descendants(item.id).has(product.category.id),
    ).length,
  }))
  const categoryNavigation = {
    brand: selectedBrand,
    total: navigationProducts.length,
    categories: brandSlug
      ? navigationCategories.filter((item) => item.product_count > 0)
      : navigationCategories,
  }
  if (scopedCategoryScenario) {
    products = navigationProducts
    if (category) {
      const selected = categories.find((item) => item.slug === category)
      const categoryIds = !selected
        ? new Set()
        : categoryScenario &&
            url.searchParams.get('category_descendants') !== '1'
          ? new Set([selected.id])
          : descendants(selected.id)
      products = products.filter((product) =>
        categoryIds.has(product.category.id),
      )
    }
  }
  if (
    (category === 'mosaic' && !scopedCategoryScenario) ||
    url.searchParams.get('brand') === 'empty' ||
    scenario === 'standalone-empty'
  )
    products = []
  const scopePrices = products
    .filter((product) => product.price !== null)
    .map((product) => Number(product.price))
  const priceRange = scopePrices.length
    ? {
        min: Math.min(...scopePrices).toFixed(2),
        max: Math.max(...scopePrices).toFixed(2),
      }
    : null
  const filters = {
    price_range: priceRange,
    brands: [
      { id: 1, slug: 'atlas', name: 'Atlas' },
      { id: 2, slug: 'empty', name: 'Другой бренд' },
    ],
    collections:
      brandSlug === 'atlas'
        ? [{ id: 1, name: 'Stone', brand_slug: 'atlas' }]
        : [],
    attributes:
      category === 'tile'
        ? definitions
        : category === 'bath'
          ? [
              {
                id: 9,
                type: 'select',
                name: 'Материал сантехники',
                slug: 'plumbing-material',
                unit: null,
                options: [
                  { value: 'acrylic', label: 'Акрил' },
                  { value: 'steel', label: 'Сталь' },
                ],
              },
            ]
          : [],
  }
  if (isFilterOptions)
    return send({ filters, category_navigation: categoryNavigation })
  if (url.searchParams.get('in_stock') === '1')
    products = products.filter((p) => p.in_stock)
  if (url.searchParams.get('is_on_sale') === '1')
    products = products.filter((p) => p.is_on_sale)
  if (url.searchParams.get('price_from'))
    products = products.filter(
      (p) =>
        p.price !== null &&
        Number(p.price) >= Number(url.searchParams.get('price_from')),
    )
  if (url.searchParams.get('price_to'))
    products = products.filter(
      (p) =>
        p.price !== null &&
        Number(p.price) <= Number(url.searchParams.get('price_to')),
    )
  if (Object.keys(attributes).length)
    products = products.filter((p) => {
      if (scenario === 'standalone-attribute-values') {
        const values = {
          1: p.id % 2 ? 'gray' : 'white',
          2: p.id % 2 ? 'gray' : 'white',
          3: 'true',
          4: p.id === 3 ? '600' : '0',
          5: p.id === 3 ? '1.25' : '0.5',
          6: p.id === 3 ? '2026-12-31' : '2026-01-01',
          7: p.id === 27 ? '2–20' : p.id === 3 ? '1–10' : '1–6',
          8: p.id === 3 ? longDescription : 'матовая',
        }
        return Object.entries(attributes).every(([id, filter]) => {
          const actual = values[id]
          if (filter.values) return filter.values.includes(actual)
          if (filter.text) return actual.includes(filter.text)
          return (
            (filter.min === undefined || actual >= filter.min) &&
            (filter.max === undefined || actual <= filter.max)
          )
        })
      }
      if (scenario !== 'standalone-sizes-colors') return p.id <= 3
      const size =
        p.id === 27
          ? '900×900'
          : p.id === 3
            ? '300×3000'
            : p.id === 2
              ? '600×300'
              : '300×300'
      const color = ['#FFFFFF', '#EFDFCE', '#808080'][(p.id - 1) % 3]
      return Object.entries(attributes).every(([id, filter]) => {
        const actual = id === '7' ? size : color
        return filter.values
          ? filter.values.includes(actual)
          : actual.includes(filter.text || '')
      })
    })
  const sort = url.searchParams.get('sort')
  if (sort === 'name_desc' || sort === 'newest') products.reverse()
  if (sort?.startsWith('price_'))
    products.sort((a, b) =>
      a.price === null
        ? 1
        : b.price === null
          ? -1
          : (Number(a.price) - Number(b.price)) *
            (sort === 'price_desc' ? -1 : 1),
    )
  const page = Number(url.searchParams.get('page') || 1)
  const perPage = scenario === 'standalone-pagination-size' ? 10 : 24
  const activeCategory = categories.find(({ slug }) => slug === category)
  return send({
    data: products.slice((page - 1) * perPage, page * perPage),
    categories,
    category_navigation: categoryNavigation,
    brand_navigation: scopedCategoryScenario
      ? brands
      : scenario === 'standalone-brand-menu'
        ? [
            { id: 101, name: '41zero42', slug: '41zero42' },
            { id: 102, name: '9Cento', slug: '9cento' },
            { id: 103, name: 'Атлас', slug: 'atlas-ru' },
            { id: 104, name: 'Ёлка', slug: 'elka' },
            { id: 105, name: 'Ясень', slug: 'yasen' },
            { id: 106, name: 'Équipe', slug: 'equipe' },
            { id: 107, name: '  «Atlas»', slug: 'atlas' },
            ...Array.from({ length: 32 }, (_, index) => ({
              id: 200 + index,
              name:
                index === 0
                  ? 'Atelier с очень длинным названием производителя керамической плитки'
                  : `Atelier ${String(index).padStart(2, '0')}`,
              slug: `atelier-${index}`,
            })),
          ]
        : scenario === 'standalone-brand-menu-latin'
          ? [{ id: 107, name: 'Beta', slug: 'beta' }]
          : [],
    meta: {
      current_page: page,
      last_page: Math.max(1, Math.ceil(products.length / perPage)),
      per_page: perPage,
      total: products.length,
      ...(categoryScenario || scenario === 'standalone-managed-seo'
        ? {
            active_category: activeCategory
              ? {
                  slug: activeCategory.slug,
                  seo: categoryScenario
                    ? null
                    : {
                        title: category === 'tile' ? 'SEO категории' : '  ',
                        description:
                          category === 'tile' ? 'Метаописание категории' : null,
                        og_title: null,
                        og_description: null,
                        canonical_path:
                          category === 'tile' ? '/delivery' : '/preview/draft',
                        og_image_url:
                          category === 'tile'
                            ? '/images/page-intro/about.webp'
                            : 'https://name:secret@media.example/unsafe.webp',
                      },
                }
              : null,
          }
        : {}),
    },
    filters,
  })
}
