import { computed, ref } from 'vue'
import { usePaginatedCollection } from '../../../composables/usePaginatedCollection'
import {
  deleteStore,
  getStores,
  saveStore,
  saveWorkingHours,
} from '../services/stores'
import type { Store, StoreForm, WorkingHour } from '../types/store.types'

const blankForm = (): StoreForm => ({
  name: '',
  address: '',
  phone: null,
  is_published: false,
  image_media_id: null,
  map_embeds: { yandex: '', two_gis: '', google: '' },
})

export function useStores() {
  const list = usePaginatedCollection<Store>('Не удалось загрузить магазины.')
  const editing = ref<Store | null>(null)
  const hoursStore = ref<Store | null>(null)
  const form = ref<StoreForm>(blankForm())
  const hours = ref<WorkingHour[]>([])
  const editorOpen = ref(false)
  const busy = ref(false)
  const photoPending = ref(false)
  const photoUploading = ref(false)
  const formError = ref('')
  const hoursError = ref('')
  const deleteError = ref('')
  const success = ref('')
  const initialForm = ref('')
  const initialHours = ref('')
  const dirty = computed(
    () =>
      (editorOpen.value &&
        (photoPending.value ||
          JSON.stringify(form.value) !== initialForm.value)) ||
      (hoursStore.value !== null &&
        JSON.stringify(hours.value) !== initialHours.value),
  )
  function confirmDiscard(): boolean {
    return (
      !busy.value &&
      !photoUploading.value &&
      (!dirty.value ||
        window.confirm('Есть несохранённые изменения магазина. Отменить их?'))
    )
  }

  async function load(
    page = list.pagination.value?.current_page ?? 1,
  ): Promise<void> {
    await list.load(page, (requestedPage) => getStores({ page: requestedPage }))
  }

  function openEditor(store: Store | null = null): void {
    editing.value = store
    form.value = store
      ? {
          name: store.name,
          address: store.address,
          phone: store.phone,
          is_published: store.is_published,
          image_media_id: store.image_media_id ?? null,
          map_embeds: {
            yandex: store.map_embeds?.yandex ?? '',
            two_gis: store.map_embeds?.two_gis ?? '',
            google: store.map_embeds?.google ?? '',
          },
        }
      : blankForm()
    formError.value = ''
    initialForm.value = JSON.stringify(form.value)
    editorOpen.value = true
  }

  function openHours(store: Store): void {
    hoursStore.value = store
    hours.value = store.working_hours.map((day) => ({ ...day }))
    hoursError.value = ''
    initialHours.value = JSON.stringify(hours.value)
  }

  async function submit(): Promise<void> {
    if (busy.value || photoPending.value || photoUploading.value) return
    busy.value = true
    formError.value = ''
    success.value = ''
    try {
      await saveStore(editing.value?.id ?? null, form.value)
      editorOpen.value = false
      success.value = 'Магазин сохранён.'
      await load()
    } catch (reason) {
      formError.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось сохранить магазин.'
    } finally {
      busy.value = false
    }
  }

  async function submitHours(): Promise<void> {
    if (!hoursStore.value) return
    busy.value = true
    hoursError.value = ''
    success.value = ''
    try {
      await saveWorkingHours(hoursStore.value.id, hours.value)
      hoursStore.value = null
      success.value = 'Часы работы сохранены.'
      await load()
    } catch (reason) {
      hoursError.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось сохранить часы работы.'
    } finally {
      busy.value = false
    }
  }

  async function remove(store: Store): Promise<boolean> {
    busy.value = true
    deleteError.value = ''
    success.value = ''
    try {
      await deleteStore(store.id)
      success.value = 'Магазин удалён.'
      await list.reloadAfterDeletion((page) => getStores({ page }))
      return true
    } catch (reason) {
      deleteError.value =
        reason instanceof Error ? reason.message : 'Не удалось удалить магазин.'
      return false
    } finally {
      busy.value = false
    }
  }

  return {
    ...list,
    load,
    editing,
    hoursStore,
    form,
    hours,
    editorOpen,
    busy,
    photoPending,
    photoUploading,
    formError,
    hoursError,
    deleteError,
    success,
    dirty,
    confirmDiscard,
    openEditor,
    openHours,
    closeEditor: () => {
      if (confirmDiscard()) editorOpen.value = false
    },
    closeHours: () => {
      if (confirmDiscard()) hoursStore.value = null
    },
    submit,
    submitHours,
    remove,
  }
}
