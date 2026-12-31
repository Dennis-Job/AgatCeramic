import { createServer } from 'node:http'
import { handleCart } from './fixtures/cart-api.mjs'
import {
  handleProducts,
  products as storefrontProducts,
} from './fixtures/product-api.mjs'
import { handleCatalog } from './fixtures/catalog-api.mjs'
import { handleBrands } from './fixtures/brand-api.mjs'
import { handleCollections } from './fixtures/collection-api.mjs'
import { handleCategories } from './fixtures/category-api.mjs'
import { handleSitemap } from './fixtures/sitemap-api.mjs'

// Synthetic data, confined to the test server. No development database is used.
const intro = {
  eyebrow: 'Материалы',
  title: 'Материалы для интерьера',
  description: 'Описание материалов',
}
const seo = {
  title: 'AgatCeramic',
  description: 'Каталог материалов',
  og_title: 'AgatCeramic',
  og_description: 'Каталог материалов',
  og_image_url: null,
}
const nav = [
  { label: 'Главная', to: '/' },
  { label: 'Каталог', to: '/catalog' },
  { label: 'О нас', to: '/about' },
  { label: 'Контакты', to: '/contacts' },
]
const seoRedirects = {
  '/old-delivery': '/delivery',
  '/old-delivery.html': '/delivery',
  '/products/old-product': '/products/product-1',
  '/category/old-tile': '/category/tile',
  '/brand/old-atlas': '/brand/atlas',
  '/collection/old-atlas/old-stone': '/collection/atlas/stone',
  '/legacy/shop/tile': '/category/tile',
  '/legacy/old_tile.php': '/category/tile',
  '/products/product-1': '/products/product-2',
  '/about': '/delivery',
  '/legacy/unsafe': '//external.example/products/product-1',
}
const slides = [
  {
    id: 1,
    eyebrow: 'Коллекция',
    title: 'Материалы для вашего дома',
    description: 'Описание опубликованного слайда',
    image_url: '/images/home/hero-porcelain.webp',
    image_alt: 'Керамогранит',
    link_label: 'Каталог',
    link_url: '/catalog',
  },
]
const home = {
  hero_slides: slides,
  marquee: { topics: ['Керамика', 'Керамогранит'] },
  categories: { ...intro, items: [] },
  materials: { ...intro, note: '', items: [] },
  promo: { ...intro, link_label: 'Контакты', link_url: '/contacts' },
  about: {
    ...intro,
    image_url: null,
    image_alt: '',
    link_label: 'О нас',
    link_url: '/about',
  },
  guide: { eyebrow: 'Выбор', title: 'Как выбрать', items: [] },
  header: {
    topbar_left: '',
    topbar_right: '',
    navigation: nav,
    logo_url: null,
    logo_alt: '',
  },
  footer: {
    tagline: 'Материалы для дома',
    explore_links: [],
    message: { eyebrow: '', text: '', link_label: '', link_url: '' },
    bottom_left: 'AgatCeramic',
    bottom_right: '',
  },
  seo,
  blocks: [
    { id: 'hero', type: 'hero', enabled: true, data: { slider_id: 1, slides } },
    {
      id: 'intro',
      type: 'text',
      enabled: true,
      data: {
        title: 'Опубликованная главная',
        body: 'Содержимое главной из API',
      },
    },
    {
      id: 'hidden',
      type: 'text',
      enabled: false,
      data: { title: 'Скрытый блок', body: 'Невидимый текст' },
    },
  ],
}
let scenario = 'default'
function scenarioFooter() {
  if (scenario === 'menu-empty') return { ...home.footer, social_links: [] }
  if (scenario === 'menu-contacts' || scenario === 'menu-long')
    return {
      ...home.footer,
      social_links:
        scenario === 'menu-long'
          ? [
              ...Array.from({ length: 12 }, (_, index) => ({
                label: `Соцсеть ${index + 1} ${'ОченьДлинноеНазвание'.repeat(8)}`,
                to: `https://example.test/social-${index}`,
              })),
              { label: 'Опасно', to: 'javascript:alert(1)' },
            ]
          : [
              { label: 'Telegram', to: 'https://t.me/agat_test' },
              { label: 'ВКонтакте', to: 'https://vk.com/agat_test' },
            ],
    }
  if (!scenario.startsWith('footer-')) return home.footer
  const full = scenario === 'footer-links'
  return {
    ...home.footer,
    navigation_links: full
      ? [{ label: 'Доставка плитки', to: '/about#delivery' }]
      : [],
    explore_links: full ? [{ label: 'Коллекции', to: '/catalog' }] : [],
    social_links: full
      ? [
          { label: 'Telegram', to: 'https://t.me/agat_test' },
          { label: 'ВКонтакте', to: 'https://vk.com/agat_test' },
        ]
      : scenario === 'footer-unsafe'
        ? [{ label: 'Опасно', to: 'javascript:alert(1)' }]
        : [],
    message: full
      ? {
          eyebrow: 'AgatCeramic',
          text: 'Поверхности, которые помогают создать пространство с характером.',
          link_label: 'Каталог',
          link_url: '/catalog',
        }
      : home.footer.message,
    bottom_right: 'Политика конфиденциальности',
    bottom_right_url: full
      ? '/about#privacy'
      : scenario === 'footer-unsafe'
        ? 'javascript:alert(1)'
        : '',
  }
}
function menuNote() {
  if (!scenario.startsWith('menu-')) return {}
  return {
    menu_note:
      scenario === 'menu-empty'
        ? ''
        : scenario === 'menu-long'
          ? 'ДлинныйРусскийТекст'.repeat(50)
          : 'Ежедневно 10:00–21:00\nПоможем с выбором',
  }
}
function submenuNavigation() {
  if (!scenario.startsWith('submenu')) return null
  const children = [
    { label: 'Весь каталог', to: '/catalog' },
    { label: 'О материалах', to: '/about' },
    { label: 'Магазины', to: '/contacts' },
  ]
  if (scenario === 'submenu-unsafe')
    return [
      {
        label: 'Безопасный раздел',
        children: [
          ...children,
          { label: 'Опасный подпункт', to: 'javascript:alert(1)' },
          { label: 'С credentials', to: 'https://user:pass@example.test' },
          { label: 'С обратным слешем', to: '/\\example.test' },
        ],
      },
      {
        label: 'Пустая после фильтрации',
        children: [{ label: 'Опасно', to: '//example.test' }],
      },
    ]
  if (scenario === 'submenu-max')
    return [
      ...Array.from({ length: 15 }, (_, index) => ({
        label: `Раздел ${index + 1}: ${'ДлиннаяРусскаяСтрока'.repeat(10)}`,
        to: `/about#section-${index}`,
      })),
      {
        label: 'Последняя группа',
        children: Array.from({ length: 16 }, (_, index) => ({
          label: `Подраздел ${index + 1}: ${'Описание материала '.repeat(6)}`,
          to: `/catalog?section=${index + 1}`,
        })),
      },
    ]
  return [
    { label: 'Главная', to: '/' },
    { label: 'Каталог', children },
    {
      label: 'Информация',
      children: [
        { label: 'Контакты', to: '/contacts' },
        { label: 'Сотрудничество', to: '/cooperation' },
      ],
    },
    { label: 'Контакты повторно', to: '/contacts' },
  ]
}
function bannerBlocks() {
  const item = (id, name, image_url = null) => ({
    id,
    name,
    short_description: `Кратко: ${name}`,
    description: `Подробно: ${name}`,
    image_url,
    image_media_id: null,
    image_alt: `Фото: ${name}`,
  })
  const blocks = [
    {
      id: 'banner-grid',
      type: 'categories',
      enabled: scenario !== 'banners-grid-disabled',
      data: {
        ...intro,
        title: 'Сетка баннеров',
        items:
          scenario === 'banners-grid-empty'
            ? []
            : [
                item(
                  'grid-tile',
                  scenario === 'banners-grid-changed'
                    ? 'Изменённый баннер сетки'
                    : 'Плитка только в сетке',
                  '/images/home/category-porcelain.webp',
                ),
              ],
      },
    },
    {
      id: 'banner-menu',
      type: 'materials',
      enabled: scenario !== 'banners-menu-disabled',
      data: {
        ...intro,
        title: 'Меню баннеров',
        note: 'Уточните свойства у консультанта',
        items:
          scenario === 'banners-menu-empty'
            ? []
            : scenario === 'banners-menu-long'
              ? Array.from({ length: 12 }, (_, index) =>
                  item(
                    `menu-${index}`,
                    `Очень длинное русское название баннера ${index + 1}`,
                  ),
                )
              : scenario === 'banners-menu-changed'
                ? [item('menu-new', 'Новый баннер меню')]
                : [
                    item(
                      'menu-stone',
                      'Камень только в меню',
                      '/images/home/category-porcelain.webp',
                    ),
                    item('menu-mosaic', 'Мозаика только в меню'),
                  ],
      },
    },
  ].filter(
    (block) =>
      scenario !== 'banners-standalone-menu' || block.type === 'materials',
  )
  const menu = blocks.find((block) => block.type === 'materials')
  if (menu) {
    menu.data.items = menu.data.items.map((entry) => ({
      ...entry,
      note: 'Уточните свойства у консультанта',
    }))
  }
  if (scenario === 'banners-menu-links' && menu) {
    menu.data.note = 'Старое общее примечание'
    menu.data.items = [
      {
        ...item(
          'first',
          'Первый баннер меню',
          '/images/home/category-porcelain.webp',
        ),
        link_url: '/catalog?from=menu-first',
        note: 'Примечание первого баннера',
      },
      {
        ...item('second', 'Второй баннер меню'),
        link_url: 'https://example.test/menu-second',
        note: 'Примечание второго баннера',
      },
      { ...item('empty', 'Баннер без примечания'), link_url: null, note: '' },
      {
        ...item('unsafe', 'Небезопасная ссылка меню'),
        link_url: 'javascript:alert(1)',
        note: null,
      },
      item('legacy', 'Баннер без новых полей'),
    ]
  }
  if (scenario === 'banners-grid-links') {
    blocks[0].data.items = [
      {
        ...item(
          'grid-internal',
          'Баннер каталога',
          '/images/home/category-porcelain.webp',
        ),
        link_url: '/catalog?from=banner',
      },
      {
        ...item('grid-external', 'Внешний баннер'),
        link_url: 'https://example.test/banner',
      },
      item('grid-legacy', 'Баннер без ссылки'),
      { ...item('grid-empty', 'Пустая ссылка'), link_url: '' },
      { ...item('grid-null', 'Отсутствующая ссылка'), link_url: null },
      {
        ...item('grid-script', 'Небезопасная ссылка'),
        link_url: 'javascript:alert(1)',
      },
      {
        ...item('grid-protocol', 'Ссылка без протокола'),
        link_url: '//example.test/banner',
      },
      {
        ...item('grid-backslash', 'Обратный слеш'),
        link_url: '/\\example.test/banner',
      },
      {
        ...item('grid-credentials', 'Ссылка с паролем'),
        link_url: 'https://user:pass@example.test/banner',
      },
    ]
  }
  return blocks
}
function formattedTextBlock(draft = false) {
  const heading = draft ? 'Условия из черновика' : 'Опубликованные условия'
  return {
    id: 'formatted-text',
    type: 'text',
    enabled: true,
    data: {
      title: 'Информация для покупателей',
      body: `${heading}\nОплата при получении\nКонтакты магазина`,
      content: {
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 3, textAlign: 'right' },
            content: [{ type: 'text', text: heading }],
          },
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  {
                    type: 'paragraph',
                    content: [
                      {
                        type: 'text',
                        text: 'Оплата при получении',
                        marks: [{ type: 'bold' }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Контакты магазина',
                marks: [{ type: 'link', attrs: { href: '/contacts' } }],
              },
            ],
          },
        ],
      },
    },
  }
}

function accordionBlock(draft = false) {
  return {
    id: 'accordion',
    type: 'accordion',
    enabled: true,
    data: {
      title: 'Документы для покупателей',
      items: [
        {
          id: 'd48eabb3-fece-472c-8b94-4c52a32855ea',
          title: 'Условия покупки',
          content: formattedTextBlock(draft).data.content,
        },
        {
          id: '404219ce-7ba1-417c-850f-de41b71e6748',
          title:
            'Как изменить или отозвать согласие на обработку персональных данных',
          content: {
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Текст второго раздела' }],
              },
            ],
          },
        },
      ],
    },
  }
}

function miniCatalogBlock(draft = false) {
  const primary = {
    ...storefrontProducts[0],
    size: '600×600 мм',
    ...(scenario === 'mini-catalog-updated'
      ? { name: 'Керамогранит после обновления', price: '1799.00' }
      : {}),
  }
  const item = (id, name, imageUrl = null) => ({
    ...storefrontProducts[0],
    id,
    slug: `product-${id}`,
    name,
    image_url: imageUrl,
    image_alt: name,
    in_stock: false,
    is_on_sale: false,
  })
  return {
    id: 'manager-catalog',
    type: 'catalog',
    enabled: true,
    data: {
      title: draft ? 'Черновая подборка' : 'Подборка керамической плитки',
      description: 'Коллекции для кухни и ванной',
      ...(scenario === 'mini-catalog-legacy'
        ? {}
        : {
            tabs: [
              { id: 'empty', title: 'Пустая вкладка', items: [] },
              {
                id: 'kitchen',
                title: 'Для кухни',
                items: [
                  primary,
                  ...Array.from({ length: 8 }, (_, index) =>
                    item(
                      index + 10,
                      index === 0
                        ? 'Керамогранит для кухни с длинным названием, которое должно помещаться на нескольких строках'
                        : `Керамогранит для кухни ${index + 2}`,
                      '/images/home/category-porcelain.webp',
                    ),
                  ),
                ],
              },
              {
                id: 'bath',
                title: `Для ванной ${'ДлинноеНазвание'.repeat(7)}`,
                items: [item(3, 'Камень для ванной')],
              },
            ],
          }),
    },
  }
}
let ssrRequests = null
const heldSsrRequests = new Map()
const server = createServer(async (request, response) => {
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader(
    'Access-Control-Allow-Origin',
    process.env.CLIENT_TEST_ORIGIN || 'http://127.0.0.1:3015',
  )
  response.setHeader('Access-Control-Allow-Credentials', 'true')
  response.setHeader(
    'Access-Control-Allow-Headers',
    'Accept, Content-Type, X-Cart-Token, Idempotency-Key',
  )
  response.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, PATCH, DELETE, OPTIONS',
  )
  if (request.method === 'OPTIONS') {
    response.end()
    return
  }
  const url = new URL(request.url, 'http://127.0.0.1:8015')
  if (url.pathname === '/__ssr-performance') {
    const hold = url.searchParams.get('hold')
    if (hold !== null || url.searchParams.has('reset')) {
      for (const gate of heldSsrRequests.values()) gate.resolve()
      heldSsrRequests.clear()
      ssrRequests = []
      for (const endpoint of hold?.split(',') ?? [])
        heldSsrRequests.set(endpoint, Promise.withResolvers())
    }
    const release = url.searchParams.get('release')
    if (release !== null) {
      heldSsrRequests.get(release)?.resolve()
      heldSsrRequests.delete(release)
    }
    response.end(JSON.stringify(ssrRequests))
    return
  }
  if (ssrRequests && url.pathname.startsWith('/api/v1/')) {
    const endpoint = url.pathname.slice('/api/v1/'.length)
    ssrRequests.push(endpoint)
    await heldSsrRequests.get(endpoint)?.promise
  }
  if (handleSitemap(response, url, scenario)) return
  if (await handleCart(request, response, url)) return
  if (handleBrands(request, response, url, scenario)) return
  if (handleCollections(response, url, scenario)) return
  if (handleCategories(response, url, scenario)) return
  if (handleCatalog(request, response, url, scenario)) return
  if (handleProducts(request, response, url, scenario)) return
  if (url.pathname === '/__editor') {
    const clientOrigin =
      process.env.CLIENT_TEST_ORIGIN || 'http://127.0.0.1:3015'
    response.setHeader('Content-Type', 'text/html; charset=utf-8')
    response.end(
      `<!doctype html><html lang="ru"><head><title>Редактор</title></head><body><h1>Редактор</h1><iframe title="Черновик" referrerpolicy="no-referrer" src="${clientOrigin}/preview/about" width="1280" height="720"></iframe></body></html>`,
    )
    return
  }
  if (url.pathname === '/__scenario') {
    response.setHeader('Connection', 'close')
    scenario = url.searchParams.get('name') || 'default'
    for (const gate of heldSsrRequests.values()) gate.resolve()
    heldSsrRequests.clear()
    ssrRequests = null
    response.end('{}')
    return
  }
  const fail = (code) => {
    response.statusCode = code
    response.end(JSON.stringify({ message: 'Test response' }))
  }
  const send = (payload) => response.end(JSON.stringify(payload))
  if (url.pathname === '/api/v1/seo/redirect') {
    const source = url.searchParams.get('path')
    if (source === '/legacy/unavailable') return fail(503)
    const target = seoRedirects[source]
    return target ? send({ data: { target_path: target } }) : fail(404)
  }
  const legalType = url.pathname.match(
    /^\/api\/v1\/legal-documents\/(privacy_policy|consent)$/,
  )?.[1]
  if (legalType) {
    if (scenario === 'legal-unavailable') return fail(404)
    if (scenario === 'legal-error') return fail(503)
    return send({
      data: {
        type: legalType,
        content:
          scenario === 'legal-formatted'
            ? {
                type: 'doc',
                content: [
                  {
                    type: 'heading',
                    attrs: { level: 2, textAlign: 'right' },
                    content: [{ type: 'text', text: 'Условия обработки' }],
                  },
                  {
                    type: 'paragraph',
                    attrs: { textAlign: 'justify' },
                    content: [
                      {
                        type: 'text',
                        text: 'Важные условия',
                        marks: [{ type: 'bold' }],
                      },
                      {
                        type: 'text',
                        text: ' и подробности',
                        marks: [{ type: 'italic' }],
                      },
                    ],
                  },
                  {
                    type: 'bulletList',
                    content: [
                      {
                        type: 'listItem',
                        content: [
                          {
                            type: 'paragraph',
                            content: [{ type: 'text', text: 'Первый пункт' }],
                          },
                        ],
                      },
                    ],
                  },
                  {
                    type: 'paragraph',
                    content: [
                      {
                        type: 'text',
                        text: 'Ссылка',
                        marks: [
                          {
                            type: 'link',
                            attrs: { href: 'https://example.test' },
                          },
                        ],
                      },
                      {
                        type: 'text',
                        text: '<script>alert(1)</script>',
                        marks: [
                          {
                            type: 'link',
                            attrs: { href: 'javascript:alert(1)' },
                          },
                        ],
                      },
                    ],
                  },
                ],
              }
            : null,
        body:
          legalType === 'consent'
            ? 'Тестовый текст согласия.'
            : 'Тестовый текст политики.',
        published_at: '2026-11-03T09:00:00+00:00',
      },
    })
  }
  if (url.pathname.startsWith('/api/v1/admin/content-preview/')) {
    response.setHeader('Cache-Control', 'private, no-store')
    if (!request.headers.cookie?.includes('preview_test_session=employee'))
      return fail(401)
    if (scenario === 'preview-revoked') return fail(403)
    if (scenario === 'preview-error') return fail(503)
    if (scenario === 'preview-missing') return fail(404)
    const slug = url.pathname.split('/').at(-1)
    const blocks =
      slug === 'home'
        ? (scenario.startsWith('banners-') ? bannerBlocks() : home.blocks).map(
            (block) =>
              block.type === 'hero'
                ? {
                    ...block,
                    data: {
                      ...block.data,
                      slides: [
                        slides[0],
                        {
                          ...slides[0],
                          id: 2,
                          title: 'Второй сохранённый слайд',
                        },
                      ],
                    },
                  }
                : block,
          )
        : slug === 'catalog'
          ? [
              {
                id: 'catalog',
                type: 'catalog',
                enabled: true,
                data: {
                  title: 'Материалы',
                  description: 'Опубликованные товары',
                },
              },
            ]
          : slug === 'contacts'
            ? [
                {
                  id: 'stores',
                  type: 'stores',
                  enabled: true,
                  data: { title: 'Наши магазины' },
                },
              ]
            : []
    return send({
      data: {
        page: {
          title: 'Сохранённый черновик',
          ...(scenario === 'intro-custom'
            ? {
                intro: {
                  image_url: '/images/page-intro/about.webp',
                  image_media_id: null,
                  image_alt: 'Изображение черновика',
                },
              }
            : {}),
          slug,
          body: '',
          blocks: [
            ...blocks,
            ...(scenario === 'mini-catalog' && slug === 'home'
              ? [miniCatalogBlock(true)]
              : []),
            ...(scenario === 'formatted-page-text' && slug === 'about'
              ? [formattedTextBlock(true)]
              : []),
            ...(scenario === 'accordion-page' && slug === 'about'
              ? [accordionBlock(true)]
              : []),
            {
              id: 'draft-text',
              type: 'text',
              enabled: true,
              data: {
                title: 'Сохранённый текст черновика',
                body: 'Черновик <script>window.unsafe = true</script>',
              },
            },
            {
              id: 'draft-hidden',
              type: 'text',
              enabled: false,
              data: { title: 'Выключенный блок черновика', body: '' },
            },
            ...(scenario === 'intro-later-hero'
              ? [
                  {
                    id: 'later-hero',
                    type: 'hero',
                    enabled: true,
                    data: { slider_id: 1, slides },
                  },
                ]
              : []),
          ],
          seo: { ...seo, title: 'Сохранённый черновик' },
        },
        appearance: {
          header: {
            ...home.header,
            topbar_right: 'Черновая шапка',
            ...menuNote(),
            navigation: submenuNavigation() ?? home.header.navigation,
          },
          footer: scenarioFooter(),
          ...(scenario === 'standalone-filter-appearance'
            ? { filters: { visible_options_limit: 2 } }
            : {}),
        },
      },
    })
  }
  if (url.pathname === '/api/v1/site-appearance') {
    if (scenario === 'appearance-error') return fail(503)
    const longNavigation = [
      { label: 'Каталог керамической плитки и керамогранита', to: '/catalog' },
      { label: 'Условия доставки и обслуживания покупателей', to: '/about' },
      { label: 'Контакты наших магазинов и салонов', to: '/contacts' },
      { label: 'Советы по выбору материалов для ремонта', to: '/' },
    ]
    const navigation =
      submenuNavigation() ??
      (scenario === 'long-navigation'
        ? longNavigation
        : scenario === 'max-navigation'
          ? [
              ...longNavigation,
              ...Array.from({ length: 12 }, (_, index) => ({
                label: 'ДлиннаяРусскаяСтрока'.repeat(12),
                to: `/about#section-${index}`,
              })),
            ]
          : scenario === 'seo-redirect-navigation'
            ? [
                ...nav,
                {
                  label: 'Архив доставки',
                  to: '/old-delivery?utm_source=menu#terms',
                },
              ]
            : scenario === 'header-navigation'
              ? [...nav, { label: 'Сотрудничество', to: '/cooperation' }]
              : home.header.navigation)
    return send({
      data: {
        header: {
          ...home.header,
          topbar_left: 'Прежний текст слева',
          topbar_right: 'Общее оформление сайта',
          ...menuNote(),
          navigation,
          ...(scenario === 'structured-data-logo'
            ? { logo_url: '/images/home/category-tile.webp' }
            : {}),
          ...(scenario === 'structured-data-invalid-logo'
            ? { logo_url: 'https://' }
            : {}),
        },
        footer: scenarioFooter(),
        ...(scenario === 'standalone-filter-appearance'
          ? { filters: { visible_options_limit: 1 } }
          : {}),
      },
    })
  }
  if (url.pathname === '/api/v1/home-page') {
    if (scenario === 'hero-lifecycle')
      return send({
        data: {
          ...home,
          blocks: home.blocks.map((block) =>
            block.type === 'hero'
              ? {
                  ...block,
                  data: {
                    ...block.data,
                    slides: [
                      slides[0],
                      { ...slides[0], id: 2, title: 'Второй слайд' },
                    ],
                  },
                }
              : block,
          ),
        },
      })
    if (scenario.startsWith('mini-catalog'))
      return send({
        data: { ...home, blocks: [...home.blocks, miniCatalogBlock()] },
      })
    if (scenario.startsWith('home-brand-carousel'))
      return send({
        data: {
          ...home,
          blocks: [
            home.blocks[0],
            { id: 'logos', type: 'marquee', enabled: true, data: home.marquee },
            ...home.blocks.slice(1),
          ],
        },
      })
    if (scenario.startsWith('banners-'))
      return send({ data: { ...home, blocks: bannerBlocks() } })
    if (scenario === 'hero-after-empty-materials')
      return send({
        data: {
          ...home,
          blocks: [
            {
              id: 'empty-materials',
              type: 'materials',
              enabled: true,
              data: home.materials,
            },
            ...home.blocks,
          ],
        },
      })
    if (scenario === 'missing') return fail(404)
    if (scenario === 'error') return fail(503)
    if (scenario === 'noindex')
      return send({ data: { ...home, is_indexable: false } })
    if (scenario === 'indexable')
      return send({ data: { ...home, is_indexable: true } })
    if (scenario === 'standalone-categories')
      return send({
        data: {
          ...home,
          blocks: [
            {
              id: 'categories',
              type: 'categories',
              enabled: true,
              data: {
                ...intro,
                items: [
                  {
                    id: 'tile',
                    name: 'Керамическая плитка',
                    short_description: 'Описание',
                    description: 'Описание материала',
                    image_url: null,
                    image_alt: '',
                  },
                ],
              },
            },
            {
              id: 'materials',
              type: 'materials',
              enabled: false,
              data: home.materials,
            },
          ],
        },
      })
    return send({ data: home })
  }
  if (url.pathname.startsWith('/api/v1/pages/')) {
    if (scenario === 'missing') return fail(404)
    if (scenario === 'error') return fail(503)
    const slug = url.pathname.split('/').at(-1)
    if (slug === 'draft-only' || slug === 'old-delivery') return fail(404)
    const title =
      {
        contacts: 'Контакты',
        about: 'О нас',
        catalog: 'Каталог',
        cooperation: 'Сотрудничество',
        delivery: 'Доставка',
        payment: 'Оплата',
        designers: 'Дизайнерам',
      }[slug] || 'Доставка керамической плитки и материалов для ремонта'
    let blocks =
      slug === 'contacts'
        ? [
            {
              id: 'stores',
              type: 'stores',
              enabled: true,
              data: { title: 'Наши магазины' },
            },
          ]
        : slug === 'catalog'
          ? [
              {
                id: 'catalog',
                type: 'catalog',
                enabled: true,
                data: {
                  title: 'Материалы',
                  description: 'Опубликованные товары',
                },
              },
            ]
          : [
              {
                id: 'second',
                type: 'text',
                enabled: true,
                data: {
                  title: 'Второй блок поставлен первым',
                  body: 'Текст из API <script>window.unsafe = true</script>',
                },
              },
              {
                id: 'first',
                type: 'text',
                enabled: true,
                data: {
                  title: 'Первый блок поставлен вторым',
                  body: 'Длинный русский текст о материалах и свойствах',
                },
              },
              {
                id: 'hidden',
                type: 'text',
                enabled: false,
                data: { title: 'Скрытый блок', body: 'Невидимый текст' },
              },
            ]
    if (slug === 'about' && scenario.startsWith('mini-catalog'))
      blocks = [...blocks, miniCatalogBlock()]
    if (slug === 'about' && scenario === 'formatted-page-text')
      blocks = [...blocks, formattedTextBlock()]
    if (slug === 'about' && scenario === 'accordion-page')
      blocks = [...blocks, accordionBlock()]
    if (scenario === 'long-strings')
      blocks = [
        {
          id: 'stores',
          type: 'stores',
          enabled: true,
          data: { title: 'Заголовок'.repeat(28) },
        },
      ]
    if (scenario === 'intro-hero')
      blocks = [
        {
          id: 'before-hero-disabled',
          type: 'text',
          enabled: false,
          data: { title: 'Выключенное вступление', body: '' },
        },
        {
          id: 'hero',
          type: 'hero',
          enabled: true,
          data: { slider_id: 1, slides },
        },
        ...blocks,
      ]
    if (
      scenario === 'intro-later-hero' ||
      scenario === 'intro-later-empty-hero'
    )
      blocks = [
        ...blocks,
        {
          id: 'later-hero',
          type: 'hero',
          enabled: true,
          data: {
            slider_id: 1,
            slides: scenario === 'intro-later-empty-hero' ? [] : slides,
          },
        },
      ]
    return send({
      data: {
        ...(scenario === 'intro-custom' || scenario === 'intro-broken'
          ? {
              intro: {
                image_url:
                  scenario === 'intro-broken'
                    ? '/missing-intro.webp'
                    : '/images/page-intro/rospis.webp',
                image_media_id: null,
                image_alt: 'Авторская композиция',
              },
            }
          : {}),
        ...(scenario === 'noindex' ? { is_indexable: false } : {}),
        ...(scenario === 'indexable' ? { is_indexable: true } : {}),
        title,
        slug,
        body: '',
        blocks:
          scenario === 'empty-page' || slug === 'cooperation' ? [] : blocks,
        seo: {
          ...seo,
          title: `${title} — AgatCeramic`,
          description: 'Опубликованное описание страницы',
        },
      },
    })
  }
  if (url.pathname === '/api/v1/site-settings') {
    if (scenario === 'contacts-error') return fail(503)
    return send({
      data:
        scenario === 'empty' || scenario === 'menu-empty'
          ? { seller_name: null, address: null, phones: [], email: null }
          : {
              seller_name:
                scenario === 'long-strings'
                  ? 'Продавец'.repeat(30)
                  : 'Тестовый продавец',
              address:
                scenario === 'long-strings'
                  ? 'Адрес'.repeat(80)
                  : 'Тестовый адрес',
              phones: ['+7 (900) 000-00-00', '+7 (900) 111-11-11'],
              email: 'shop@example.test',
              ...(scenario === 'legacy-contacts'
                ? {}
                : {
                    partner_email:
                      scenario === 'partner-long'
                        ? `${'business'.repeat(25)}@example.test`
                        : 'partners@example.test',
                  }),
            },
    })
  }
  if (url.pathname === '/api/v1/stores') {
    if (scenario === 'contacts-error') return fail(503)
    const page = Number(url.searchParams.get('page') || 1)
    return send({
      data:
        scenario === 'empty'
          ? []
          : [
              {
                id: page,
                name: `Магазин ${page}`,
                address:
                  'Очень длинный адрес магазина для проверки адаптивности и переносов строк',
                phone: null,
                ...(scenario === 'store-maps' && page === 1
                  ? {
                      image_url: '/images/home/category-porcelain.webp',
                      image_alt: 'Вход в магазин',
                      map_embeds: {
                        yandex: 'https://api-maps.yandex.ru/frame/v1/-/Example',
                        two_gis:
                          'https://platform.2gis.ru/api/map-constructor/widget?data=example',
                        google: 'https://www.google.com/maps/embed?pb=example',
                      },
                    }
                  : {}),
                working_hours: Array.from({ length: 7 }, (_, index) => ({
                  weekday: index + 1,
                  is_closed: index > 4,
                  opens_at: index > 4 ? null : '09:00',
                  closes_at: index > 4 ? null : '18:00',
                })),
              },
            ],
      meta: { last_page: scenario === 'empty' ? 1 : 2 },
    })
  }
  if (url.pathname === '/api/v1/catalog') {
    if (scenario === 'catalog-error') return fail(503)
    const page = Number(url.searchParams.get('page') || 1)
    const catalogEmpty = scenario === 'empty'
    return send({
      data: catalogEmpty
        ? []
        : [
            {
              id: page,
              name: `Керамогранит с длинным русским названием ${page}`,
              slug: 'test',
              description: 'Описание материала из товарного модуля',
              price: '1234.50',
              old_price: null,
              unit: 'square_meter',
              is_on_sale: false,
              in_stock: false,
              size: null,
              category: { id: 1, name: 'Керамогранит', slug: 'porcelain' },
              brand: null,
              image_url: '/images/home/category-porcelain.webp',
              image_alt: 'Поверхность материала',
            },
          ],
      categories: [
        {
          id: 1,
          name: 'Керамогранит',
          slug: 'porcelain',
          description: '',
          image_url: null,
        },
      ],
      meta: {
        current_page: page,
        last_page: catalogEmpty ? 1 : 2,
        per_page: 1,
        total: catalogEmpty ? 0 : 2,
      },
    })
  }
  fail(404)
})
server.listen(
  Number(process.env.CLIENT_TEST_API_PORT ?? 8015),
  '127.0.0.1',
  () => {
    if (process.send) process.send({ port: server.address().port })
  },
)
