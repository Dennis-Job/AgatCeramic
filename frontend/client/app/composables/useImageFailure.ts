// A cached SSR image may have failed before hydration attaches the error handler.
export function useImageFailure(
  element: Readonly<Ref<HTMLImageElement | null>>,
  source: () => string | null | undefined,
) {
  const failed = ref(false)
  watch(source, () => {
    failed.value = false
  })
  watch(element, (image) => {
    if (image?.complete && image.naturalWidth === 0) failed.value = true
  })
  return failed
}
