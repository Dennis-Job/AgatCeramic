import { onBeforeUnmount, ref } from 'vue'
import { ApiError } from '../../../services/apiError'
import { generateSeoAiDrafts } from '../services/seoMetadata'
import type { SeoAiDraft, SeoEntityType } from '../types/seo.types'

export function useSeoAiDrafts() {
  const variants = ref<SeoAiDraft[]>([])
  const loading = ref(false)
  const error = ref('')
  let pending: AbortController | undefined

  function clear(): void {
    pending?.abort()
    pending = undefined
    loading.value = false
    variants.value = []
    error.value = ''
  }

  async function generate(type: SeoEntityType, id: number): Promise<void> {
    if (pending) return
    clear()
    const request = new AbortController()
    pending = request
    loading.value = true
    try {
      const { variants: drafts } = await generateSeoAiDrafts(
        type,
        id,
        request.signal,
      )
      if (request.signal.aborted) return
      variants.value = drafts
      if (!drafts.length)
        error.value = 'Модель не предложила черновиков. Попробуйте ещё раз.'
    } catch (reason) {
      if (!request.signal.aborted)
        error.value =
          reason instanceof ApiError
            ? reason.message
            : 'Не удалось сгенерировать черновики SEO.'
    } finally {
      if (!request.signal.aborted) {
        pending = undefined
        loading.value = false
      }
    }
  }

  onBeforeUnmount(clear)

  return { variants, loading, error, generate, clear }
}
