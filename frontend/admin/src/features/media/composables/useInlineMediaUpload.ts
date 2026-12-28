import { getCurrentScope, onScopeDispose, ref } from 'vue'
import { uploadMedia } from '../services/media'
import type { Media } from '../types/media.types'

export function useInlineMediaUpload(
  kind: Media['kind'],
  onUploaded: (media: Media) => void,
  successMessage = 'Файл загружен и выбран. Сохраните черновик, чтобы закрепить выбор.',
) {
  const file = ref<File | null>(null)
  const title = ref('')
  const alt = ref('')
  const uploading = ref(false)
  const error = ref('')
  const success = ref('')
  const inputKey = ref(0)
  let active = true
  if (getCurrentScope()) {
    onScopeDispose(() => {
      active = false
      file.value = null
      title.value = ''
      alt.value = ''
    })
  }
  function chooseFile(selectedFile: File | null): void {
    file.value = selectedFile
    title.value = file.value?.name.replace(/\.[^.]+$/, '') ?? ''
    error.value = ''
    success.value = ''
    if (
      kind === 'document' &&
      selectedFile &&
      (selectedFile.type !== 'application/pdf' ||
        selectedFile.size > 20 * 1024 * 1024)
    ) {
      file.value = null
      title.value = ''
      inputKey.value++
      error.value = 'Выберите PDF размером не больше 20 МБ.'
    }
  }
  function choose(event: Event): void {
    chooseFile((event.target as HTMLInputElement).files?.[0] ?? null)
  }
  async function upload(): Promise<void> {
    if (!active || !file.value || uploading.value) return
    if (!title.value.trim() || (kind === 'image' && !alt.value.trim())) {
      error.value =
        kind === 'document'
          ? 'Укажите название документа.'
          : 'Укажите название и описание изображения.'
      return
    }
    uploading.value = true
    error.value = ''
    success.value = ''
    try {
      const media = await uploadMedia(
        file.value,
        kind,
        title.value.trim(),
        alt.value.trim(),
      )
      if (!active) return
      onUploaded(media)
      file.value = null
      title.value = ''
      alt.value = ''
      inputKey.value++
      success.value = successMessage
    } catch (reason) {
      if (!active) return
      error.value =
        reason instanceof Error ? reason.message : 'Не удалось загрузить файл.'
    } finally {
      uploading.value = false
    }
  }
  return {
    cancel: () => {
      if (!uploading.value) {
        file.value = null
        inputKey.value++
        error.value = ''
      }
    },
    file,
    title,
    alt,
    uploading,
    error,
    success,
    inputKey,
    choose,
    chooseFile,
    upload,
  }
}
