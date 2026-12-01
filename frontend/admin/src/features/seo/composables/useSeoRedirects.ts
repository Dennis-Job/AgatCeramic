import { computed, ref, watch } from 'vue'
import { usePaginatedCollection } from '../../../composables/usePaginatedCollection'
import { ApiError } from '../../../services/apiError'
import {
  deleteSeoRedirect,
  listSeoRedirects,
  saveSeoRedirect,
} from '../services/seoRedirects'
import type { SeoRedirect, SeoRedirectPaths } from '../types/seoRedirects.types'

type Editor = { id: number | null; paths: SeoRedirectPaths }

function trimPaths(paths: SeoRedirectPaths): SeoRedirectPaths {
  return {
    source_path: paths.source_path.trim(),
    target_path: paths.target_path.trim(),
  }
}

export function useSeoRedirects() {
  const list = usePaginatedCollection<SeoRedirect>(
    'Не удалось загрузить редиректы.',
  )
  const editor = ref<Editor | null>(null)
  const savedRule = ref<SeoRedirect | null>(null)
  const deleting = ref<SeoRedirect | null>(null)
  const mutationError = ref('')
  const deleteError = ref('')
  const fieldErrors = ref<Partial<SeoRedirectPaths>>({})
  const success = ref('')
  const busy = ref(false)
  const dirty = computed(() => {
    if (!editor.value) return false
    const paths = trimPaths(editor.value.paths)
    return (
      paths.source_path !== (savedRule.value?.source_path ?? '') ||
      paths.target_path !== (savedRule.value?.target_path ?? '')
    )
  })

  function load(page = 1) {
    return list.load(page, listSeoRedirects)
  }

  function setEditor(rule?: SeoRedirect): void {
    savedRule.value = rule ?? null
    editor.value = {
      id: rule?.id ?? null,
      paths: {
        source_path: rule?.source_path ?? '',
        target_path: rule?.target_path ?? '',
      },
    }
    fieldErrors.value = {}
    mutationError.value = ''
  }

  function confirmDiscard(): boolean {
    return (
      !busy.value &&
      (!dirty.value ||
        window.confirm('Есть несохранённые изменения редиректа. Отменить их?'))
    )
  }

  function openEditor(rule?: SeoRedirect): boolean {
    if (busy.value) return false
    if (editor.value && editor.value.id === (rule?.id ?? null)) return true
    if (!confirmDiscard()) return false
    setEditor(rule)
    success.value = ''
    return true
  }

  function cancelEditor(): void {
    const rule = savedRule.value ?? list.items.value[0]
    if (rule) setEditor(rule)
    else editor.value = null
  }

  watch(list.items, (items) => {
    if (!editor.value && items[0]) setEditor(items[0])
  })

  function updatePath(field: keyof SeoRedirectPaths, value: string): void {
    if (!editor.value) return
    editor.value.paths[field] = value
    delete fieldErrors.value[field]
    mutationError.value = ''
  }

  function openDelete(): void {
    deleting.value = savedRule.value
    deleteError.value = ''
    success.value = ''
  }

  async function save(): Promise<boolean> {
    if (!editor.value || busy.value || !dirty.value) return false
    const { id, paths } = editor.value
    busy.value = true
    mutationError.value = ''
    fieldErrors.value = {}
    try {
      const saved = await saveSeoRedirect(id, trimPaths(paths))
      setEditor(saved)
      await load(id === null ? 1 : list.pagination.value?.current_page)
      success.value = id === null ? 'Редирект добавлен.' : 'Редирект сохранён.'
      return true
    } catch (reason) {
      if (reason instanceof ApiError) {
        fieldErrors.value = {
          source_path: reason.details.source_path?.[0],
          target_path: reason.details.target_path?.[0],
        }
      }
      if (!fieldErrors.value.source_path && !fieldErrors.value.target_path) {
        mutationError.value =
          reason instanceof Error
            ? reason.message
            : 'Не удалось сохранить редирект.'
      }
      return false
    } finally {
      busy.value = false
    }
  }

  async function remove(): Promise<boolean> {
    if (!deleting.value || busy.value) return false
    busy.value = true
    deleteError.value = ''
    try {
      await deleteSeoRedirect(deleting.value.id)
      deleting.value = null
      editor.value = null
      savedRule.value = null
      mutationError.value = ''
      await list.reloadAfterDeletion(listSeoRedirects)
      success.value = 'Редирект удалён.'
      return true
    } catch (reason) {
      deleteError.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось удалить редирект.'
      return false
    } finally {
      busy.value = false
    }
  }

  return {
    ...list,
    load,
    editor,
    savedRule,
    deleting,
    mutationError,
    deleteError,
    fieldErrors,
    success,
    busy,
    dirty,
    openEditor,
    cancelEditor,
    confirmDiscard,
    updatePath,
    openDelete,
    save,
    remove,
  }
}
