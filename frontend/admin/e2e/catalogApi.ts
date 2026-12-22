import type { Page } from '@playwright/test'
import type { DeferredApiRequests } from './deferredApi'

const now = '2026-08-20T10:00:00.000Z'

export const category = {
  id: 1,
  parent_id: null,
  name: 'Керамогранит',
  slug: 'keramogranit',
  description: 'Напольная плитка',
  image_id: null,
  image: null,
  documents: [],
  sku_prefix: '1',
  is_parent: true,
  is_active: true,
  sort_order: 10,
  children: [],
  created_at: now,
  updated_at: now,
}

export const brand = {
  id: 1,
  name: 'Kerama Marazzi',
  slug: 'kerama-marazzi',
  description: 'Российский бренд',
  logo_id: null,
  logo: null,
  cover_id: null,
  cover: null,
  documents: [],
  country_code: 'RU',
  is_active: true,
  show_in_catalog_menu: false,
  created_at: now,
  updated_at: now,
}

export const attributeGroup = {
  id: 1,
  name: 'Размеры',
  slug: 'dimensions',
  description: 'Габариты изделия',
  sort_order: 10,
  created_at: now,
  updated_at: now,
}

export const attribute = {
  id: 1,
  attribute_group_id: 1,
  name: 'Ширина',
  slug: 'width',
  type: 'decimal',
  unit: 'см',
  is_filterable: true,
  is_required: true,
  is_visible_on_product_page: true,
  sort_order: 10,
  options: [],
  created_at: now,
  updated_at: now,
}

export const sharedAttribute = {
  ...attribute,
  id: 2,
  attribute_group_id: null,
  name: 'Тип поверхности и декоративной текстуры',
  slug: 'surface-and-decorative-texture-type',
  type: 'string',
  unit: null,
  is_required: false,
  sort_order: 20,
}

export const optionalSelectAttribute = {
  ...attribute,
  id: 3,
  attribute_group_id: null,
  name: 'Рисунок',
  slug: 'pattern',
  type: 'select',
  unit: null,
  is_required: false,
  sort_order: 30,
  options: [
    { value: 'stone', label: 'Камень', sort_order: 0 },
    { value: 'wood', label: 'Дерево', sort_order: 1 },
  ],
}

export const product = {
  id: 1,
  category_id: 1,
  brand_id: 1,
  name: 'Монте Тиберио',
  slug: 'monte-tiberio',
  description: 'Матовый керамогранит',
  sku: 'MONTE-TIBERIO',
  article_number: 'KM-100',
  barcode: '4601234567890',
  unit: 'square_meter',
  price: '1990.00',
  old_price: null,
  stock_quantity: 12,
  is_active: true,
  is_on_sale: false,
  category,
  brand,
  created_at: now,
  updated_at: now,
}

const groupedVariant = {
  ...product,
  id: 2,
  name: 'Монте Тиберио Тёмный',
  slug: 'monte-tiberio-dark',
  sku: 'MONTE-TIBERIO-DARK',
  article_number: 'KM-101',
  barcode: null,
}
export const sourceProductGroup = {
  id: 1,
  name: 'Монте Тиберио',
  code: 'MONTE-TIBERIO-GROUP',
  axes: [attribute],
  products: [
    {
      ...product,
      axis_values: [{ attribute_id: attribute.id, value: '60.00', attribute }],
    },
    {
      ...groupedVariant,
      axis_values: [{ attribute_id: attribute.id, value: '120.00', attribute }],
    },
  ],
  created_at: now,
  updated_at: now,
}

type ApiOptions = {
  emptyPath?: string
  errorPath?: string
  deferredRequests?: DeferredApiRequests
  importErrors?: boolean
  auth?: 'allowed' | 'unauthenticated' | 'forbidden'
  sourceProductInGroup?: boolean
  includeSharedAttribute?: boolean
  includeOptionalSelectAttribute?: boolean
  sourceProduct?: Partial<typeof product>
  initialProductImages?: Array<{
    id: number
    url: string
    alt: string
    is_primary: boolean
    sort_order: number
  }>
}

function page(
  data: unknown[],
  currentPage = 1,
  lastPage = 1,
  total = data.length,
) {
  return {
    data,
    meta: {
      current_page: currentPage,
      last_page: lastPage,
      per_page: 15,
      total,
      from: data.length ? (currentPage - 1) * 15 + 1 : null,
      to: data.length ? (currentPage - 1) * 15 + data.length : null,
    },
  }
}

function paginatedFixture(
  url: URL,
  first: Record<string, unknown>,
  secondName: string,
) {
  const second = {
    ...first,
    id: 2,
    name: secondName,
    slug: `${String(first.slug)}-2`,
  }
  if (url.searchParams.get('per_page') === '100')
    return page([first, second], 1, 1, 2)
  const currentPage = Number(url.searchParams.get('page') ?? '1')
  return page(currentPage === 2 ? [second] : [first], currentPage, 2, 16)
}

export async function mockCatalogApi(
  pageContext: Page,
  options: ApiOptions = {},
): Promise<void> {
  await pageContext.route('**/*.jpg', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><path fill="#ddd" d="M0 0h120v60H0z"/></svg>',
    }),
  )
  const { id, name, code } = sourceProductGroup
  const groupSummary = { id, name, code }
  let catalogProduct = {
    ...product,
    ...options.sourceProduct,
    group: options.sourceProductInGroup ? groupSummary : null,
  }
  const createdProducts: Array<typeof catalogProduct> = []
  const productImages = new Map<
    number,
    Array<{
      id: number
      product_id: number
      url: string
      mime_type: string
      size: number
      alt: string
      is_primary: boolean
      sort_order: number
      created_at: string
      updated_at: string
    }>
  >([
    [
      1,
      (options.initialProductImages ?? []).map((image) => ({
        ...image,
        product_id: 1,
        mime_type: 'image/jpeg',
        size: 1024,
        created_at: now,
        updated_at: now,
      })),
    ],
  ])
  const withPrimaryImage = (item: typeof product) => {
    const primary =
      (productImages.get(item.id) ?? []).find((image) => image.is_primary) ??
      null
    return {
      ...item,
      primary_image: primary
        ? { id: primary.id, url: primary.url, alt: primary.alt }
        : null,
    }
  }
  await pageContext.route('**/sanctum/csrf-cookie', async (route) =>
    route.fulfill({ status: 204 }),
  )
  await pageContext.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/api/v1', '')

    await options.deferredRequests?.wait(path)
    if (options.errorPath === path) {
      await route.fulfill({
        status: 500,
        json: { error: { message: 'Тестовая ошибка каталога' } },
      })
      return
    }

    if (path === '/admin/auth/me') {
      if (options.auth === 'unauthenticated') {
        await route.fulfill({
          status: 401,
          json: { error: { message: 'Unauthenticated' } },
        })
        return
      }
      await route.fulfill({
        json: {
          data: {
            id: 1,
            name: 'Тестовый администратор',
            email: 'admin@example.test',
            status: 'active',
            last_login_at: now,
            permissions:
              options.auth === 'forbidden'
                ? []
                : ['catalog.manage', 'imports.manage'],
          },
        },
      })
      return
    }

    if (path === '/admin/categories/overview') {
      const assignedAttributes = [
        attribute,
        ...(options.includeSharedAttribute ? [sharedAttribute] : []),
        ...(options.includeOptionalSelectAttribute
          ? [optionalSelectAttribute]
          : []),
      ]
      await route.fulfill({
        json: {
          data:
            options.emptyPath === path
              ? []
              : [
                  {
                    ...category,
                    attributes: assignedAttributes,
                    attribute_groups: [attributeGroup],
                  },
                ],
        },
      })
      return
    }

    if (path === '/admin/categories/tree') {
      await route.fulfill({
        json: { data: options.emptyPath === path ? [] : [category] },
      })
      return
    }

    if (path === '/admin/media') {
      await route.fulfill({ json: page([]) })
      return
    }

    if (path === '/admin/brands/options') {
      await route.fulfill({
        json: {
          data: [
            { id: 2, name: 'Italon' },
            { id: brand.id, name: brand.name },
          ],
        },
      })
      return
    }

    if (path === '/admin/brands') {
      await route.fulfill({
        json:
          options.emptyPath === path
            ? page([])
            : paginatedFixture(url, brand, 'Italon'),
      })
      return
    }

    if (path === '/admin/products/filter-counts') {
      await route.fulfill({
        json: { data: { active: 16, hidden: 16, sale: 16, regular: 16 } },
      })
      return
    }

    if (path === '/admin/attribute-groups') {
      await route.fulfill({
        json:
          options.emptyPath === path
            ? page([])
            : paginatedFixture(url, attributeGroup, 'Поверхность'),
      })
      return
    }

    if (path === '/admin/attributes') {
      await route.fulfill({
        json:
          options.emptyPath === path
            ? page([])
            : paginatedFixture(url, attribute, 'Длина'),
      })
      return
    }

    if (
      path === '/admin/products/export' ||
      path === '/admin/products/import-template' ||
      path === '/admin/product-imports/1/errors' ||
      path === '/admin/products/group-import-template' ||
      path === '/admin/product-group-imports/1/errors' ||
      path === '/admin/products/price-status-template' ||
      path === '/admin/product-price-status-imports/1/errors'
    ) {
      await route.fulfill({
        body: 'mock xlsx',
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition':
            'attachment; filename="products-2026-09-01-120000.xlsx"',
          'Access-Control-Expose-Headers': 'Content-Disposition',
        },
      })
      return
    }

    if (path === '/admin/product-image-imports/1/errors') {
      await route.fulfill({
        body: 'sku,entry,error',
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition':
            'attachment; filename="product-image-import-1-errors.csv"',
          'Access-Control-Expose-Headers': 'Content-Disposition',
        },
      })
      return
    }

    if (
      path === '/admin/product-image-imports' &&
      route.request().method() === 'POST'
    ) {
      await route.fulfill({
        status: 202,
        json: {
          data: {
            id: 1,
            filename: 'images.zip',
            status: 'pending',
            total_folders: 0,
            processed_folders: 0,
            created_images: 0,
            replaced_images: 0,
            failed_folders: 0,
            errors: [],
            has_error_file: false,
            error_message: null,
            created_at: now,
            started_at: null,
            completed_at: null,
          },
        },
      })
      return
    }

    if (path === '/admin/product-image-imports/1') {
      await route.fulfill({
        json: {
          data: {
            id: 1,
            filename: 'images.zip',
            status: 'completed',
            total_folders: 2,
            processed_folders: 2,
            created_images: 3,
            replaced_images: 1,
            failed_folders: options.importErrors ? 1 : 0,
            errors: options.importErrors
              ? [
                  {
                    sku: 'UNKNOWN-SKU',
                    entry: 'UNKNOWN-SKU_1.jpg',
                    messages: ['Товар с таким SKU не найден.'],
                  },
                ]
              : [],
            has_error_file: Boolean(options.importErrors),
            error_message: null,
            created_at: now,
            started_at: now,
            completed_at: now,
          },
        },
      })
      return
    }

    if (
      path === '/admin/products/import' &&
      route.request().method() === 'POST'
    ) {
      await route.fulfill({
        status: 202,
        json: {
          data: {
            id: 1,
            category_id: 1,
            total_rows: 0,
            failed_rows: 0,
            row_errors: [],
            has_error_file: false,
            filename: 'products.xlsx',
            status: 'pending',
            created_rows: 0,
            updated_rows: 0,
            processed_rows: 0,
            error_message: null,
            created_at: now,
            started_at: null,
            completed_at: null,
          },
        },
      })
      return
    }

    if (
      path === '/admin/products/group-import' &&
      route.request().method() === 'POST'
    ) {
      await route.fulfill({
        status: 202,
        json: {
          data: {
            id: 1,
            operation: 'group',
            category_id: null,
            total_rows: 0,
            failed_rows: 0,
            row_errors: [],
            has_error_file: false,
            filename: 'product-groups.xlsx',
            status: 'pending',
            created_rows: 0,
            updated_rows: 0,
            processed_rows: 0,
            error_message: null,
            created_at: now,
            started_at: null,
            completed_at: null,
          },
        },
      })
      return
    }

    if (
      path === '/admin/products/price-status-import' &&
      route.request().method() === 'POST'
    ) {
      await route.fulfill({
        status: 202,
        json: {
          data: {
            id: 1,
            operation: 'price_status',
            category_id: null,
            total_rows: 0,
            failed_rows: 0,
            row_errors: [],
            has_error_file: false,
            filename: 'product-price-status.xlsx',
            status: 'pending',
            created_rows: 0,
            updated_rows: 0,
            processed_rows: 0,
            error_message: null,
            created_at: now,
            started_at: null,
            completed_at: null,
          },
        },
      })
      return
    }

    if (path === '/admin/product-imports/1') {
      await route.fulfill({
        json: {
          data: {
            id: 1,
            category_id: 1,
            total_rows: 5,
            failed_rows: options.importErrors ? 1 : 0,
            row_errors: options.importErrors
              ? [
                  {
                    row: 4,
                    name: 'Керамогранит с очень длинным наименованием для проверки переноса текста в модальном окне загрузки товаров',
                    messages: [
                      'Товар с таким наименованием уже существует.',
                      'Выберите значение из списка «Поверхность».',
                    ],
                  },
                ]
              : [],
            has_error_file: Boolean(options.importErrors),
            filename: 'products.xlsx',
            status: 'completed',
            created_rows: options.importErrors ? 4 : 5,
            updated_rows: 0,
            processed_rows: 5,
            error_message: null,
            created_at: now,
            started_at: now,
            completed_at: now,
          },
        },
      })
      return
    }

    if (path === '/admin/product-group-imports/1') {
      await route.fulfill({
        json: {
          data: {
            id: 1,
            operation: 'group',
            category_id: null,
            total_rows: 2,
            failed_rows: options.importErrors ? 1 : 0,
            row_errors: options.importErrors
              ? [
                  {
                    row: 2,
                    name: 'MONTE-TIBERIO-GROUP',
                    messages: [
                      'Состав группы не соответствует выбранным осям.',
                    ],
                  },
                ]
              : [],
            has_error_file: Boolean(options.importErrors),
            filename: 'product-groups.xlsx',
            status: 'completed',
            created_rows: 0,
            updated_rows: options.importErrors ? 1 : 2,
            processed_rows: 2,
            error_message: null,
            created_at: now,
            started_at: now,
            completed_at: now,
          },
        },
      })
      return
    }

    if (path === '/admin/product-price-status-imports/1') {
      await route.fulfill({
        json: {
          data: {
            id: 1,
            operation: 'price_status',
            category_id: null,
            total_rows: 3,
            failed_rows: options.importErrors ? 1 : 0,
            row_errors: [],
            has_error_file: Boolean(options.importErrors),
            filename: 'product-price-status.xlsx',
            status: 'completed',
            created_rows: 0,
            updated_rows: options.importErrors ? 2 : 3,
            processed_rows: 3,
            error_message: null,
            created_at: now,
            started_at: now,
            completed_at: now,
          },
        },
      })
      return
    }

    if (path === '/admin/products') {
      if (route.request().method() === 'POST') {
        const payload = route.request().postDataJSON() as typeof product
        const createdProduct = {
          ...catalogProduct,
          ...payload,
          id: 3,
          sku: '1000001',
          category,
          brand,
          group: null,
          is_active: false,
          created_at: now,
          updated_at: now,
        }
        createdProducts.push(createdProduct)
        productImages.set(createdProduct.id, [])
        await route.fulfill({ status: 201, json: { data: createdProduct } })
        return
      }
      if (createdProducts.length) {
        await route.fulfill({
          json: page([
            withPrimaryImage(catalogProduct),
            ...createdProducts.map(withPrimaryImage),
          ]),
        })
        return
      }
      await route.fulfill({
        json:
          options.emptyPath === path
            ? page([])
            : paginatedFixture(
                url,
                withPrimaryImage(catalogProduct),
                'Про Стоун',
              ),
      })
      return
    }

    const productItemMatch = path.match(/^\/admin\/products\/(1|3)$/)
    if (productItemMatch && route.request().method() === 'DELETE') {
      await route.fulfill({ status: 204 })
      return
    }
    if (productItemMatch && route.request().method() === 'PATCH') {
      const productId = Number(productItemMatch[1])
      const payload = route.request().postDataJSON() as Partial<typeof product>
      if (productId === 1) {
        catalogProduct = { ...catalogProduct, ...payload }
        await route.fulfill({
          json: { data: withPrimaryImage(catalogProduct) },
        })
        return
      }
      const createdProduct = createdProducts.find(
        (item) => item.id === productId,
      )!
      Object.assign(createdProduct, payload)
      await route.fulfill({ json: { data: withPrimaryImage(createdProduct) } })
      return
    }

    const imageCollectionMatch = path.match(
      /^\/admin\/products\/(1|3)\/images$/,
    )
    if (imageCollectionMatch) {
      const productId = Number(imageCollectionMatch[1])
      const images = productImages.get(productId) ?? []
      if (route.request().method() === 'POST') {
        const id = Math.max(0, ...images.map((image) => image.id)) + 1
        const sku =
          createdProducts.find((item) => item.id === productId)?.sku ??
          catalogProduct.sku
        const image = {
          id,
          product_id: productId,
          url: `/uploaded-${productId}-${id}.jpg`,
          mime_type: 'image/jpeg',
          size: 1024,
          alt: `${sku}_${id}`,
          is_primary: images.length === 0,
          sort_order: images.length,
          created_at: now,
          updated_at: now,
        }
        images.push(image)
        productImages.set(productId, images)
        await route.fulfill({ status: 201, json: { data: image } })
        return
      }
      await route.fulfill({
        json: page([...images].sort((a, b) => a.sort_order - b.sort_order)),
      })
      return
    }

    const imageOrderMatch = path.match(
      /^\/admin\/products\/(1|3)\/images\/order$/,
    )
    if (imageOrderMatch && route.request().method() === 'PUT') {
      const productId = Number(imageOrderMatch[1])
      const images = productImages.get(productId) ?? []
      const { image_ids: ids } = route.request().postDataJSON() as {
        image_ids: number[]
      }
      const imagesById = new Map(images.map((image) => [image.id, image]))
      if (
        !ids.length ||
        ids.length !== images.length ||
        new Set(ids).size !== ids.length ||
        ids.some((id) => !imagesById.has(id))
      ) {
        await route.fulfill({
          status: 422,
          json: { error: { code: 'validation_failed' } },
        })
        return
      }
      const ordered = ids.map((id, sort_order) => ({
        ...imagesById.get(id)!,
        sort_order,
        is_primary: sort_order === 0,
      }))
      productImages.set(productId, ordered)
      await route.fulfill({ json: { data: ordered } })
      return
    }

    const imageItemMatch = path.match(
      /^\/admin\/products\/(1|3)\/images\/(\d+)$/,
    )
    if (imageItemMatch) {
      const productId = Number(imageItemMatch[1])
      const imageId = Number(imageItemMatch[2])
      const images = productImages.get(productId) ?? []
      if (route.request().method() === 'DELETE') {
        const remaining = images.filter((image) => image.id !== imageId)
        if (remaining.length && !remaining.some((image) => image.is_primary))
          remaining[0].is_primary = true
        productImages.set(productId, remaining)
        await route.fulfill({ status: 204 })
        return
      }
      const payload = route.request().postDataJSON() as {
        sort_order?: number
        is_primary?: boolean
      }
      if (payload.is_primary)
        images.forEach((image) => {
          image.is_primary = image.id === imageId
        })
      const image = images.find((item) => item.id === imageId)!
      Object.assign(image, payload)
      await route.fulfill({ json: { data: image } })
      return
    }

    if (
      path === '/admin/categories/1/attributes' ||
      path === '/admin/categories/1/assignments'
    ) {
      const categoryAttributes = [attribute]
      if (options.includeSharedAttribute)
        categoryAttributes.push(sharedAttribute)
      if (options.includeOptionalSelectAttribute)
        categoryAttributes.push(optionalSelectAttribute)
      const data = path.endsWith('/assignments')
        ? {
            revision: 'original',
            attributes: categoryAttributes.map(
              ({ id, sort_order, is_required, attribute_group_id }) => ({
                id,
                sort_order,
                is_required,
                attribute_group_id,
              }),
            ),
            attribute_groups: [{ id: attributeGroup.id, sort_order: 0 }],
          }
        : categoryAttributes
      await route.fulfill({ json: { data } })
      return
    }

    if (path === '/admin/categories/1/attribute-groups') {
      await route.fulfill({ json: { data: [attributeGroup] } })
      return
    }

    if (path === '/admin/products/1/attributes') {
      const values: unknown[] = [
        {
          id: 1,
          product_id: 1,
          attribute_id: attribute.id,
          value: '60.00',
          attribute,
        },
      ]
      if (options.includeSharedAttribute)
        values.push({
          id: 2,
          product_id: 1,
          attribute_id: sharedAttribute.id,
          value: 'Матовая',
          attribute: sharedAttribute,
        })
      if (options.includeOptionalSelectAttribute)
        values.push({
          id: 3,
          product_id: 1,
          attribute_id: optionalSelectAttribute.id,
          value: 'stone',
          attribute: optionalSelectAttribute,
        })
      await route.fulfill({ json: { data: values } })
      return
    }

    if (
      path === '/admin/products/1/relations' ||
      path === '/admin/products/3/attributes' ||
      path === '/admin/products/3/relations'
    ) {
      await route.fulfill({ json: { data: [] } })
      return
    }

    if (path === '/admin/product-groups/lookup') {
      const search = (url.searchParams.get('search') ?? '').toLocaleLowerCase(
        'ru',
      )
      const found =
        catalogProduct.group &&
        [name, code].some((value) =>
          value.toLocaleLowerCase('ru').includes(search),
        )
      await route.fulfill({ json: { data: found ? [groupSummary] : [] } })
      return
    }

    if (
      path === '/admin/product-groups/1' ||
      path === '/admin/product-groups'
    ) {
      if (route.request().method() === 'DELETE') {
        catalogProduct = { ...catalogProduct, group: null }
        await route.fulfill({ status: 204 })
        return
      }
      const groupFixture = {
        ...sourceProductGroup,
        products: [
          {
            ...catalogProduct,
            axis_values: [
              { attribute_id: attribute.id, value: '60.00', attribute },
            ],
          },
          sourceProductGroup.products[1],
        ],
      }
      await route.fulfill({
        json: path.endsWith('/1')
          ? { data: groupFixture }
          : page(catalogProduct.group ? [groupFixture] : []),
      })
      return
    }

    if (
      path === '/admin/products/1/relation-candidates' ||
      path === '/admin/products/3/relation-candidates'
    ) {
      await route.fulfill({
        json: {
          data: [
            {
              ...product,
              id: 2,
              name: 'Про Стоун',
              sku: 'PRO-STONE',
              slug: 'pro-stone',
            },
          ],
        },
      })
      return
    }

    await route.fulfill({
      status: 404,
      json: { error: { message: `Unhandled test route: ${path}` } },
    })
  })
}
