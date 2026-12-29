/** Owns header geometry and browser subscriptions, independently of open panels. */
export function useSiteHeaderMeasurements() {
  const topbar = ref<HTMLElement | null>(null)
  const header = ref<HTMLElement | null>(null)
  const headerBottom = ref(0)
  const scrolled = ref(false)
  const desktopViewport = ref(false)
  const headerHeight = useSiteHeaderHeight()
  const headerAreaHeight = useSiteHeaderAreaHeight()
  let observer: ResizeObserver | undefined

  function updateHeaderBottom() {
    scrolled.value = window.scrollY > 10
    if (header.value) {
      const bounds = header.value.getBoundingClientRect()
      headerBottom.value = bounds.bottom
      headerHeight.value = bounds.height
    }
  }

  function measureHeaderArea() {
    updateHeaderBottom()
    headerAreaHeight.value =
      headerHeight.value + (topbar.value?.getBoundingClientRect().height ?? 0)
  }

  function onResize() {
    measureHeaderArea()
    desktopViewport.value = !window.matchMedia('(max-width: 1024px)').matches
  }

  onMounted(() => {
    onResize()
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', updateHeaderBottom, { passive: true })
    observer = new ResizeObserver(measureHeaderArea)
    watch(
      [header, topbar],
      ([headerElement, topbarElement]) => {
        observer?.disconnect()
        if (headerElement)
          observer?.observe(headerElement, { box: 'border-box' })
        if (topbarElement)
          observer?.observe(topbarElement, { box: 'border-box' })
        measureHeaderArea()
      },
      { immediate: true, flush: 'post' },
    )
  })

  onUnmounted(() => {
    window.removeEventListener('resize', onResize)
    window.removeEventListener('scroll', updateHeaderBottom)
    observer?.disconnect()
  })

  return {
    topbar,
    header,
    headerBottom,
    scrolled,
    desktopViewport,
    updateHeaderBottom,
  }
}
