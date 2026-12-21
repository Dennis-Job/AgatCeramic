<script setup lang="ts">
import type { VNode } from 'vue'
import { fetchStores } from '~/services/contentPages'
import { useSellerContacts } from '~/composables/useSellerContacts'
import MediaSplit from '~/components/shared/MediaSplit.vue'
import PageState from '~/components/shared/PageState.vue'
import SectionHeading from '~/components/shared/SectionHeading.vue'
import { formatPhone, normalizePhoneInput } from '~/utils/phone'
import StoreMaps from './StoreMaps.vue'

defineProps<{ title: string }>()
const { requestBase, publicBase } = usePublicApiConfig()
const sellerContacts = useSellerContacts()
const publishedStores = useAsyncData('published-stores', () =>
  fetchStores(requestBase, publicBase),
)
const {
  data: seller,
  status: sellerStatus,
  error: sellerError,
  refresh: refreshSeller,
} = sellerContacts
const { data: stores, status, error, refresh } = publishedStores
await Promise.all([sellerContacts, publishedStores])
const failedPhotos = reactive(new Set<string>())
const weekdays = [
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
  'Воскресенье',
]
const hasContacts = computed(
  () =>
    seller.value &&
    (seller.value.seller_name ||
      seller.value.address ||
      seller.value.email ||
      seller.value.phones.length),
)
function phoneUrl(phone: string) {
  const normalized = normalizePhoneInput(phone)
  return normalized && /^\+7\d{10}$/.test(normalized)
    ? `tel:${normalized}`
    : undefined
}
function hideFailedPhoto(vnode: VNode) {
  const image = vnode.el as HTMLImageElement
  const source = image.getAttribute('src')
  if (source && image.complete && image.naturalWidth === 0) {
    failedPhotos.add(source)
  }
}
</script>

<template>
  <section class="section section--soft">
    <div class="container">
      <SectionHeading eyebrow="AgatCeramic" :title="title" />
      <PageState
        v-if="sellerError || sellerStatus === 'pending'"
        title="Реквизиты продавца"
        :message="
          sellerError
            ? 'Не удалось загрузить контакты продавца.'
            : 'Загружаем контакты…'
        "
        :error="!!sellerError"
        :loading="sellerStatus === 'pending'"
        @retry="refreshSeller()"
      />
      <div v-else-if="hasContacts" class="seller">
        <h3 v-if="seller?.seller_name">{{ seller.seller_name }}</h3>
        <p v-if="seller?.address">{{ seller.address }}</p>
        <a v-if="seller?.phones[0]" :href="phoneUrl(seller.phones[0])">{{
          formatPhone(seller.phones[0])
        }}</a>
        <a v-if="seller?.email" :href="`mailto:${seller.email}`">{{
          seller.email
        }}</a>
      </div>
      <p v-else class="empty-note" role="status">
        Контакты продавца пока не опубликованы.
      </p>
    </div>
    <div v-if="error || status === 'pending'" class="container">
      <PageState
        title="Магазины"
        :message="
          error
            ? 'Не удалось загрузить магазины и часы работы.'
            : 'Загружаем магазины…'
        "
        :error="!!error"
        :loading="status === 'pending'"
        @retry="refresh()"
      />
    </div>
    <div v-else-if="stores?.length" class="container stores">
      <MediaSplit
        v-for="store in stores"
        :key="store.id"
        as="article"
        equal-columns
      >
        <div class="store-details">
          <h3 class="media-split__title">{{ store.name }}</h3>
          <p class="store-address">{{ store.address }}</p>
          <a v-if="store.phone" :href="phoneUrl(store.phone)">{{
            formatPhone(store.phone)
          }}</a>
          <dl aria-label="Часы работы" class="hours">
            <div
              v-for="day in [...store.working_hours].sort(
                (a, b) => a.weekday - b.weekday,
              )"
              :key="day.weekday"
            >
              <dt>{{ weekdays[day.weekday - 1] }}</dt>
              <dd>
                {{
                  day.is_closed
                    ? 'Выходной'
                    : `${day.opens_at}–${day.closes_at}`
                }}
              </dd>
            </div>
          </dl>
          <StoreMaps
            v-if="store.map_embeds"
            :store-name="store.name"
            :embeds="store.map_embeds"
          />
        </div>
        <template
          v-if="store.image_url && !failedPhotos.has(store.image_url)"
          #media
        >
          <img
            :src="store.image_url"
            :alt="store.image_alt || `Магазин «${store.name}»`"
            class="store-photo"
            loading="lazy"
            decoding="async"
            @vue:mounted="hideFailedPhoto"
            @error="failedPhotos.add(store.image_url)"
          />
        </template>
      </MediaSplit>
    </div>
    <p v-else class="container empty-note" role="status">
      Адреса магазинов и часы работы пока не опубликованы.
    </p>
  </section>
</template>

<style scoped>
.seller {
  overflow-wrap: anywhere;
  max-width: 680px;
  margin: 0 auto 64px;
  text-align: center;
}
.seller h3 {
  margin: 0 0 16px;
  font-size: 22px;
  font-weight: 500;
}
.seller p {
  color: var(--color-muted);
  line-height: 1.8;
}
a {
  display: block;
  width: fit-content;
  max-width: 100%;
  margin-block: 12px;
  border-bottom: 1px solid var(--color-line);
  padding-block: 8px;
  overflow-wrap: anywhere;
}
.seller a {
  margin-inline: auto;
}
.stores {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 48px;
}
.store-details {
  width: min(100%, 480px);
}
.store-address {
  margin: 0;
  color: var(--color-ink-soft);
  font-size: 14px;
  line-height: 1.9;
}
.store-photo {
  position: absolute;
  inset: 0;
}
.hours {
  margin: 28px 0 0;
  font-size: 13px;
}
.hours div {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding-block: 10px;
  border-bottom: 1px solid var(--color-line);
}
dd {
  margin: 0;
  text-align: right;
}
.empty-note {
  text-align: center;
}
</style>
