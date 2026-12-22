export function useSiteHeaderAreaHeight() {
  // Initial size of the storefront's 40px topbar and 64px header.
  return useState<number>('site-header-area-height', () => 104)
}
