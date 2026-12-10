import type { AsyncDataRequestStatus } from '#app'
import type { Ref } from 'vue'
import {
  categoryPath,
  collectionPath,
  siteOrigin,
} from '#shared/utils/pageUrls'
import { brandPath } from '~/features/brands/services/brands'
import type { PublicBrand } from '~/features/brands/types/brand'
import type { PublicCollection } from '~/features/collections/types/collection'
import { productPath } from '~/features/product/services/products'
import type { ContentPage } from '~/types/contentPage'
import {
  canPublishStructuredData,
  jsonLdScript,
  schemaContext,
} from '~/utils/structuredData'
import type {
  CatalogQuery,
  PublicCategory,
  StandaloneCatalog,
} from '../types/catalog'

interface CatalogSeoPage {
  content?: ContentPage | null
  brand?: PublicBrand
  category?: PublicCategory
  collection?: PublicCollection
}

interface CatalogSeoListing {
  response: Readonly<Ref<StandaloneCatalog | undefined>>
  status: Readonly<Ref<AsyncDataRequestStatus>>
  query: Readonly<Ref<CatalogQuery>>
  hasError: () => boolean
  hasCategoryQuery: () => boolean
}

export function useCatalogSeo(
  page: Readonly<CatalogSeoPage>,
  { response, status, query, hasError, hasCategoryQuery }: CatalogSeoListing,
) {
  const origin = siteOrigin(
    useRuntimeConfig().public.siteUrl || useRequestURL().origin,
  )
  const pageUrl = computed(() =>
    new URL(
      page.collection
        ? collectionPath(page.collection.brand_slug, page.collection.slug)
        : page.brand
          ? brandPath(page.brand.slug)
          : page.category
            ? categoryPath(page.category.slug)
            : '/catalog',
      origin,
    ).toString(),
  )
  const seo = computed(() => page.content?.seo)
  const activeCategory = computed(() => {
    const category = response.value?.meta.active_category
    return status.value === 'success' && category?.slug === query.value.category
      ? category
      : undefined
  })
  const managedSeo = computed(() => {
    if (page.collection) return undefined
    if (page.brand) return page.brand.seo
    if (page.category) return page.category.seo
    return activeCategory.value?.seo
  })
  const canonical = computed(() => {
    if (hasError() || !response.value) return undefined
    const path = managedSeo.value?.canonicalPath
    if (path) return new URL(path, origin).toString()
    if (
      !page.brand &&
      !page.collection &&
      !page.category &&
      activeCategory.value
    )
      return new URL(categoryPath(activeCategory.value.slug), origin).toString()
    return pageUrl.value
  })
  const pageTitle = computed(() =>
    page.collection
      ? `${page.collection.headline?.trim() || page.collection.name} — ${page.collection.brand_name} — AgatCeramic`
      : page.brand
        ? `${page.brand.name} — AgatCeramic`
        : page.category
          ? `${page.category.name} — AgatCeramic`
          : seo.value?.title || 'Каталог — AgatCeramic',
  )
  const description = computed(() =>
    page.collection
      ? page.collection.description?.trim().slice(0, 300) ||
        `Товары коллекции «${page.collection.name}» в каталоге AgatCeramic.`
      : page.brand
        ? page.brand.description?.slice(0, 300) ||
          `Товары ${page.brand.name} в каталоге AgatCeramic.`
        : page.category
          ? Array.from(page.category.description || '')
              .slice(0, 300)
              .join('')
              .trim() ||
            `Товары категории «${page.category.name}» в каталоге AgatCeramic.`
          : seo.value?.description ||
            'Каталог плитки, керамогранита, мозаики и материалов для ремонта.',
  )
  const robots = computed(() =>
    hasError() ||
    page.content?.isIndexable === false ||
    (page.category && hasCategoryQuery()) ||
    Object.entries(query.value).some(([key, value]) =>
      (key === 'brand' && (page.brand || page.collection)) ||
      (key === 'category' && page.category) ||
      key === 'collection_slug'
        ? false
        : key === 'page'
          ? value !== '1'
          : key === 'sort'
            ? value !== 'name_asc'
            : !!value,
    )
      ? 'noindex,follow'
      : (managedSeo.value?.robots ?? 'index,follow'),
  )
  useSeoMeta({
    title: () => managedSeo.value?.title || pageTitle.value,
    description: () => managedSeo.value?.description || description.value,
    ogTitle: () =>
      managedSeo.value?.ogTitle ||
      managedSeo.value?.title ||
      (page.brand || page.collection || page.category
        ? pageTitle.value
        : seo.value?.ogTitle || pageTitle.value),
    ogDescription: () =>
      managedSeo.value?.ogDescription ||
      managedSeo.value?.description ||
      (page.brand || page.collection || page.category
        ? description.value
        : seo.value?.ogDescription || description.value),
    ogImage: () => {
      const image =
        managedSeo.value?.ogImage ||
        page.collection?.image_url ||
        page.brand?.logoUrl ||
        page.category?.imageUrl ||
        seo.value?.ogImage
      return image ? new URL(image, pageUrl.value).toString() : undefined
    },
    ogUrl: pageUrl,
    ogType: 'website',
    robots,
  })
  const structuredData = computed(() => {
    if (
      status.value !== 'success' ||
      !response.value ||
      !canPublishStructuredData(pageUrl.value, canonical.value, robots.value)
    )
      return []

    const items = response.value.data.map((product, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: product.name,
      url: new URL(productPath(product.slug), origin).toString(),
    }))
    const brand = page.brand
    return [
      jsonLdScript({
        '@context': schemaContext,
        '@type': 'CollectionPage',
        name:
          page.collection?.name ||
          brand?.name ||
          page.category?.name ||
          page.content?.title ||
          'Каталог',
        url: pageUrl.value,
        inLanguage: 'ru-RU',
        description: description.value,
        mainEntity: items.length
          ? { '@type': 'ItemList', itemListElement: items }
          : undefined,
        about: brand
          ? {
              '@type': 'Brand',
              name: brand.name,
              url: pageUrl.value,
              description: brand.description || undefined,
              logo: brand.logoUrl
                ? new URL(brand.logoUrl, origin).toString()
                : undefined,
            }
          : undefined,
      }),
    ]
  })
  useHead(() => ({
    link: canonical.value ? [{ rel: 'canonical', href: canonical.value }] : [],
    script: structuredData.value,
  }))
}
