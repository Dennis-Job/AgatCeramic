import { computed, onMounted, ref, watch } from 'vue'
import {
  getAppearance,
  publishAppearance,
  saveAppearanceSection,
} from '../services/appearance'
import type {
  AppearanceDraft,
  AppearanceSection,
  NavigationEditorDraft,
  SiteAppearance,
} from '../types/appearance.types'
import { navigationError } from '../validation/navigation'
import { footerError } from '../validation/footer'

const sections: AppearanceSection[] = ['header', 'footer', 'filters']

function toDraft(result: SiteAppearance): AppearanceDraft {
  return {
    ...result,
    filters: {
      visible_options_limit:
        result.filters.visible_options_limit?.toString() ?? '',
    },
  }
}

export function useAppearance() {
  const content = ref<AppearanceDraft | null>(null)
  const saved = ref<AppearanceDraft | null>(null)
  const navigationDraft = ref<NavigationEditorDraft>({ rows: [] })
  const loading = ref(false)
  const saving = ref(false)
  const publishing = ref(false)
  const error = ref('')
  const success = ref('')
  const filterLimitError = ref('')
  watch(
    () => content.value?.filters.visible_options_limit,
    () => {
      filterLimitError.value = ''
    },
  )
  const busy = computed(() => saving.value || publishing.value || loading.value)
  function isDirty(section: AppearanceSection): boolean {
    return Boolean(
      content.value &&
      saved.value &&
      JSON.stringify(content.value[section]) !==
        JSON.stringify(saved.value[section]),
    )
  }
  const dirty = computed(() => sections.some(isDirty))

  async function load(): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      const result = toDraft(await getAppearance())
      navigationDraft.value.rows = []
      content.value = structuredClone(result)
      saved.value = result
    } catch (reason) {
      error.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось загрузить общее оформление.'
    } finally {
      loading.value = false
    }
  }
  async function save(section: AppearanceSection): Promise<void> {
    const draft = content.value
    if (!draft || busy.value) return
    if (section === 'footer') {
      const invalid = footerError(draft.footer)
      if (invalid) {
        error.value = invalid
        success.value = ''
        return
      }
    }
    if (section === 'header') {
      if ((draft.header.menu_note?.length ?? 0) > 1000) {
        error.value = 'Текст под контактами: допустимо до 1000 символов.'
        success.value = ''
        return
      }
      const invalid = navigationError(draft.header.navigation)
      if (invalid) {
        error.value = invalid
        success.value = ''
        return
      }
    }
    let submitted: SiteAppearance[AppearanceSection]
    if (section === 'filters') {
      error.value = ''
      success.value = ''
      const rawLimit = draft.filters.visible_options_limit.trim()
      const limit = rawLimit ? Number(rawLimit) : null
      if (
        limit !== null &&
        (!/^\d+$/.test(rawLimit) || !Number.isSafeInteger(limit) || limit < 1)
      ) {
        filterLimitError.value =
          'Введите целое число от 1 до 9 007 199 254 740 991.'
        return
      }
      filterLimitError.value = ''
      submitted = { visible_options_limit: limit }
    } else {
      submitted = draft[section]
    }
    saving.value = true
    error.value = ''
    success.value = ''
    try {
      const beforeSave = sections.map((name) => ({
        name,
        value: JSON.stringify(draft[name]),
        unsaved: name !== section && isDirty(name),
      }))
      const result = toDraft(await saveAppearanceSection(section, submitted))
      const stillLocal = beforeSave.filter(
        ({ name, value, unsaved }) =>
          unsaved || JSON.stringify(draft[name]) !== value,
      )
      content.value = {
        ...structuredClone(result),
        ...Object.fromEntries(
          stillLocal.map(({ name }) => [name, draft[name]]),
        ),
      }
      content.value.footer.bottom_left = result.footer.bottom_left
      saved.value = result
      success.value =
        'Черновик раздела сохранён. Опубликуйте оформление, чтобы обновить сайт.'
    } catch (reason) {
      error.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось сохранить оформление.'
    } finally {
      saving.value = false
    }
  }
  async function publish(): Promise<void> {
    if (
      !content.value ||
      busy.value ||
      dirty.value ||
      !content.value.has_unpublished_changes
    )
      return
    publishing.value = true
    error.value = ''
    success.value = ''
    try {
      const result = toDraft(await publishAppearance())
      content.value = structuredClone(result)
      saved.value = result
      success.value = 'Общее оформление опубликовано.'
    } catch (reason) {
      error.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось опубликовать оформление.'
    } finally {
      publishing.value = false
    }
  }
  onMounted(load)
  return {
    content,
    navigationDraft,
    loading,
    saving,
    publishing,
    busy,
    error,
    filterLimitError,
    success,
    dirty,
    isDirty,
    load,
    save,
    publish,
  }
}
