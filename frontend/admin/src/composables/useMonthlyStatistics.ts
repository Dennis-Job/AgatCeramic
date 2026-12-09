import { getCurrentScope, onScopeDispose, ref, watch } from 'vue'

type MonthlyStatisticsOptions<T> = {
  initialMonth: string
  load: (month: string) => Promise<T>
  fallbackError: string
  subscribeToRefresh: (listener: () => void) => () => void
}

export function useMonthlyStatistics<T>({
  initialMonth,
  load,
  fallbackError,
  subscribeToRefresh,
}: MonthlyStatisticsOptions<T>) {
  const selectedMonth = ref(initialMonth)
  const statistics = ref<T | null>(null)
  const loading = ref(false)
  const error = ref('')
  let latestRequest = 0
  let disposed = false

  async function refresh(): Promise<void> {
    if (disposed) return
    const request = ++latestRequest
    statistics.value = null
    loading.value = true
    error.value = ''

    try {
      const result = await load(selectedMonth.value)
      if (request === latestRequest) statistics.value = result
    } catch (cause) {
      if (request === latestRequest)
        error.value = cause instanceof Error ? cause.message : fallbackError
    } finally {
      if (request === latestRequest) loading.value = false
    }
  }

  const stopWatching = watch(selectedMonth, () => void refresh(), {
    immediate: true,
    flush: 'sync',
  })
  const unsubscribe = subscribeToRefresh(() => void refresh())
  if (getCurrentScope())
    onScopeDispose(() => {
      disposed = true
      latestRequest++
      stopWatching()
      unsubscribe()
    })

  return { selectedMonth, statistics, loading, error, refresh }
}
