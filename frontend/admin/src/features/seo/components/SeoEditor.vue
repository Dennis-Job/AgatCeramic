<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { ChevronDown } from '@lucide/vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiSelect from '../../../components/ui/UiSelect.vue'
import MediaImagePreview from '../../media/components/MediaImagePreview.vue'
import MediaReferenceField from '../../media/components/MediaReferenceField.vue'
import { listSeoImages } from '../services/seoMetadata'
import type {
  SeoAiDraft,
  SeoEntityDetail,
  SeoEntityType,
  SeoMetadataFields,
  SeoRobots,
} from '../types/seo.types'
import { seoImageUrl } from '../utils/seoImageUrl'
import SeoAiDrafts from './SeoAiDrafts.vue'
import SeoTextField from './SeoTextField.vue'

const props = defineProps<{
  detail: SeoEntityDetail
  type: SeoEntityType
  aiDraftsAvailable: boolean
  applyAiDraft: (draft: SeoAiDraft) => boolean
  saving: boolean
  error: string
  success: string
  hasFields: boolean
  dirty: boolean
}>()
const emit = defineEmits<{ clear: []; save: [] }>()
const form = defineModel<SeoMetadataFields>({ required: true })
const socialOpen = ref(true)
const editingImage = ref(false)
const resetRevision = ref(0)
const titleField =
  useTemplateRef<InstanceType<typeof SeoTextField>>('titleField')
const descriptionField =
  useTemplateRef<InstanceType<typeof SeoTextField>>('descriptionField')
const robotsHelpId = useId()
const robotsLabel = 'Правила индексации'
const robotsOptions = computed<{ value: SeoRobots | ''; label: string }[]>(
  () => [
    {
      value: '',
      label: `Автоматически (${props.detail.defaults.robots ?? 'index,follow'})`,
    },
    { value: 'index,follow', label: 'Индексировать · follow' },
    { value: 'index,nofollow', label: 'Индексировать · nofollow' },
    { value: 'noindex,follow', label: 'Не индексировать · follow' },
    { value: 'noindex,nofollow', label: 'Не индексировать · nofollow' },
  ],
)
const automaticOgTitle = computed(
  () => form.value.title?.trim() || props.detail.defaults.og_title,
)
const automaticOgDescription = computed(
  () => form.value.description?.trim() || props.detail.defaults.og_description,
)
const automaticImage = computed(() =>
  seoImageUrl(props.detail.defaults.og_image_url),
)
const customImage = computed(() =>
  seoImageUrl(
    form.value.og_image_media_id === props.detail.seo.og_image_media_id
      ? props.detail.seo.og_image_url
      : null,
  ),
)

watch(
  () => props.detail,
  () => {
    editingImage.value = false
    resetRevision.value += 1
  },
)

function customizeImage(): void {
  editingImage.value = true
  void nextTick(() => document.getElementById('seo-image-label')?.focus())
}

function resetImage(): void {
  form.value.og_image_media_id = null
  editingImage.value = false
  void nextTick(() => document.getElementById('seo-customize-image')?.focus())
}

function selectImage(value: number | null | number[]): void {
  if (!Array.isArray(value)) form.value.og_image_media_id = value
}

function selectRobots(value: string): void {
  form.value.robots =
    robotsOptions.value.find((option) => option.value === value)?.value || null
}

async function transferAiDraft(draft: SeoAiDraft): Promise<void> {
  if (!props.applyAiDraft(draft)) return

  await nextTick()
  descriptionField.value?.startEditing(false)
  titleField.value?.startEditing()
}

function clear(): void {
  editingImage.value = false
  resetRevision.value += 1
  emit('clear')
}
</script>

<template>
  <form
    class="space-y-5"
    aria-label="SEO-метаданные"
    :aria-busy="saving"
    @submit.prevent="emit('save')"
  >
    <section
      :key="`search-${resetRevision}`"
      aria-labelledby="seo-search-title"
      class="space-y-3 border-t border-gray-200 pt-4"
    >
      <h3 id="seo-search-title" class="text-lg font-bold text-gray-500">
        Поисковая выдача
      </h3>
      <SeoTextField
        ref="titleField"
        v-model="form.title"
        label="Заголовок страницы"
        :automatic="detail.defaults.title"
        :maxlength="255"
        :disabled="saving"
      />
      <SeoTextField
        ref="descriptionField"
        v-model="form.description"
        label="Описание страницы"
        :automatic="detail.defaults.description"
        :maxlength="2000"
        :disabled="saving"
        multiline
      />
      <SeoAiDrafts
        v-if="aiDraftsAvailable"
        :type="type"
        :entity-id="detail.id"
        :disabled="saving"
        @apply="transferAiDraft"
      />
      <SeoTextField
        v-model="form.canonical_path"
        label="Основной адрес (canonical)"
        help="Укажите путь опубликованной страницы витрины, доступной для индексации. Например, /products/atlas. Домен подставится автоматически."
        :automatic="detail.defaults.canonical_path"
        :maxlength="1024"
        :disabled="saving"
      />
      <div class="space-y-2">
        <p class="text-sm font-medium text-gray-500">
          {{ robotsLabel }}
        </p>
        <UiSelect
          :model-value="form.robots ?? ''"
          :options="robotsOptions"
          :accessible-name="robotsLabel"
          :description-id="robotsHelpId"
          :disabled="saving"
          teleport-menu
          @update:model-value="selectRobots"
        />
        <p :id="robotsHelpId" class="text-xs text-gray-500">
          Правило действует на основной странице. Follow разрешает роботам
          переходить по ссылкам на ней, nofollow ограничивает переходы.
        </p>
      </div>
    </section>

    <section
      aria-labelledby="seo-social-title"
      class="border-t border-gray-200 pt-2"
    >
      <h3 id="seo-social-title">
        <UiButton
          type="button"
          class="w-full text-left"
          variant="neutral-ghost"
          :aria-expanded="socialOpen"
          aria-controls="seo-social-fields"
          @click="socialOpen = !socialOpen"
        >
          <span class="min-w-0 flex-1 text-lg">Соцсети и мессенджеры</span>
          <ChevronDown
            :size="20"
            aria-hidden="true"
            class="shrink-0"
            :class="{ 'rotate-180': socialOpen }"
          />
        </UiButton>
      </h3>
      <div v-show="socialOpen" id="seo-social-fields" class="space-y-3 pt-2">
        <SeoTextField
          :key="`og-title-${resetRevision}`"
          v-model="form.og_title"
          label="Заголовок Open Graph"
          :automatic="automaticOgTitle"
          :maxlength="255"
          :disabled="saving"
        />
        <SeoTextField
          :key="`og-description-${resetRevision}`"
          v-model="form.og_description"
          label="Описание Open Graph"
          :automatic="automaticOgDescription"
          :maxlength="2000"
          :disabled="saving"
          multiline
        />
        <div class="space-y-2">
          <p
            id="seo-image-label"
            tabindex="-1"
            class="text-sm font-medium text-gray-500"
          >
            Изображение Open Graph
          </p>
          <MediaReferenceField
            v-if="editingImage"
            kind="image"
            label="Изображение Open Graph"
            empty-image-label="Автоматическое изображение"
            hide-label
            :model-value="form.og_image_media_id"
            :disabled="saving"
            :load-options="listSeoImages"
            :fallback-image-url="customImage"
            @update:model-value="selectImage"
          />
          <div
            v-if="form.og_image_media_id === null || !editingImage"
            class="flex min-h-16 items-center gap-3 rounded-lg border border-gray-200 px-3 py-2"
          >
            <MediaImagePreview
              v-if="
                form.og_image_media_id === null ? automaticImage : customImage
              "
              :url="
                form.og_image_media_id === null ? automaticImage : customImage
              "
              :alt="
                form.og_image_media_id === null
                  ? 'Автоматическое изображение Open Graph'
                  : 'Сохранённое изображение Open Graph'
              "
              class="h-14 w-14"
            />
            <span v-else class="text-sm text-gray-500"
              >Изображение не задано</span
            >
          </div>
          <div class="flex min-h-8 flex-wrap items-center gap-1">
            <span
              v-if="form.og_image_media_id === null"
              class="mr-auto text-xs text-gray-500"
              >Автоматически</span
            >
            <UiButton
              v-if="!editingImage"
              id="seo-customize-image"
              type="button"
              variant="primary-ghost"
              size="sm"
              class="ml-auto"
              :aria-label="`${form.og_image_media_id === null ? 'Настроить' : 'Выбрать другое'} — Изображение Open Graph`"
              :disabled="saving"
              @click="customizeImage"
              >{{
                form.og_image_media_id === null ? 'Настроить' : 'Выбрать другое'
              }}</UiButton
            >
            <UiButton
              v-if="editingImage || form.og_image_media_id !== null"
              type="button"
              variant="neutral-ghost"
              size="sm"
              :class="{ 'ml-auto': editingImage }"
              aria-label="Сбросить — Изображение Open Graph"
              :disabled="saving"
              @click="resetImage"
              >Сбросить</UiButton
            >
          </div>
        </div>
      </div>
    </section>

    <footer class="space-y-3 border-t border-gray-200 pt-4">
      <UiAlert v-if="error">{{ error }}</UiAlert>
      <UiAlert v-if="success" tone="success" live="polite">{{
        success
      }}</UiAlert>
      <div class="flex flex-wrap justify-end gap-3">
        <UiButton
          type="button"
          variant="surface"
          :disabled="saving || !hasFields"
          @click="clear"
          >Очистить поля</UiButton
        >
        <UiButton type="submit" :loading="saving" :disabled="!dirty">{{
          saving ? 'Сохранение…' : 'Сохранить'
        }}</UiButton>
      </div>
    </footer>
  </form>
</template>
