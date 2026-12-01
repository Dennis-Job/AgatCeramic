import { categoryPath } from '#shared/utils/pageUrls'
import { schemaContext } from '~/utils/catalogStructuredData'
import { productUnitLabel } from '~/utils/productUnits'
import type { ProductDetail } from '../types/product'

export function productStructuredData(
  product: ProductDetail,
  pageUrl: string,
  origin: string,
) {
  const description = product.description?.trim().slice(0, 300)
  const images = [...product.images]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
    .map(({ url }) => new URL(url, origin).toString())
  const price = product.price
  const priceCurrency = 'RUB'
  const offers =
    price === null
      ? undefined
      : {
          '@type': 'Offer',
          price,
          priceCurrency,
          url: pageUrl,
          availability: `${schemaContext}/${product.in_stock ? 'InStock' : 'OutOfStock'}`,
          priceSpecification: {
            '@type': 'UnitPriceSpecification',
            price,
            priceCurrency,
            referenceQuantity: {
              '@type': 'QuantitativeValue',
              value: 1,
              unitText: productUnitLabel(product.unit),
            },
          },
        }

  return [
    {
      '@context': schemaContext,
      '@type': 'Product',
      name: product.name,
      sku: product.sku,
      description: description || undefined,
      url: pageUrl,
      image: images.length ? images : undefined,
      brand: product.brand
        ? { '@type': 'Brand', name: product.brand.name }
        : undefined,
      offers,
    },
    {
      '@context': schemaContext,
      '@type': 'BreadcrumbList',
      itemListElement: [
        { name: 'Главная', item: new URL('/', origin).toString() },
        {
          name: product.category.name,
          item: new URL(categoryPath(product.category.slug), origin).toString(),
        },
        { name: product.name, item: pageUrl },
      ].map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        ...item,
      })),
    },
  ]
}
