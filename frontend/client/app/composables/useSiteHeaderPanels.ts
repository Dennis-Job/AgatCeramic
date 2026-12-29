import type { Ref } from 'vue'
import type { SiteNavigationItem } from '~/types/siteAppearance'
import { searchNavigation } from '~/utils/navigation'

type Panel = 'menu' | 'search' | null
type NavigationHandle = { close: (restoreFocus?: boolean) => boolean }

interface HeaderPanelOptions {
  navigation: Ref<SiteNavigationItem[]>
  header: Ref<HTMLElement | null>
  desktopViewport: Ref<boolean>
  beforeOpen: () => void
  openCart: (event: MouseEvent) => void
}

export function useSiteHeaderPanels(options: HeaderPanelOptions) {
  const route = useRoute()
  const panel = ref<Panel>(null)
  const backdropPanel = ref<Exclude<Panel, null>>('menu')
  const desktopNavigation = ref<NavigationHandle | null>(null)
  const drawerNavigation = ref<NavigationHandle | null>(null)
  const menuPanel = ref<HTMLElement | null>(null)
  const searchPanel = ref<HTMLElement | null>(null)
  const searchInput = ref<HTMLInputElement | null>(null)
  const searchQuery = ref('')
  const searchResults = computed(() =>
    searchNavigation(options.navigation.value, searchQuery.value),
  )
  let panelTrigger: HTMLElement | null = null
  let pendingCartEvent: MouseEvent | null = null
  const leavingPanels = new Set<Element>()

  function closePanel() {
    panel.value = null
  }

  function requestCart(event: MouseEvent) {
    desktopNavigation.value?.close()
    drawerNavigation.value?.close()
    if (panel.value || leavingPanels.size) {
      pendingCartEvent = event
      panelTrigger = event.currentTarget as HTMLElement
      closePanel()
      return
    }
    options.openCart(event)
  }

  function clearSearch() {
    searchQuery.value = ''
    searchInput.value?.focus({ preventScroll: true })
  }

  function openPanel(nextPanel: Exclude<Panel, null>, event: MouseEvent) {
    desktopNavigation.value?.close()
    if (!panel.value) panelTrigger = event.currentTarget as HTMLElement
    options.beforeOpen()
    backdropPanel.value = nextPanel
    searchQuery.value = ''
    panel.value = nextPanel
  }

  function trapFocus(event: KeyboardEvent) {
    const activePanel =
      panel.value === 'menu' ? menuPanel.value : searchPanel.value
    if (!activePanel) return

    const focusable = Array.from(
      activePanel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled])',
      ),
    ).filter((element) => element.getClientRects().length > 0)
    if (!focusable.length) return

    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (
      event.shiftKey &&
      (document.activeElement === first ||
        document.activeElement === activePanel)
    ) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus()
    }
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      if (
        drawerNavigation.value?.close(true) ||
        desktopNavigation.value?.close(true)
      ) {
        event.preventDefault()
        return
      }
    }
    if (!panel.value) return
    if (event.key === 'Escape') closePanel()
    if (event.key === 'Tab') trapFocus(event)
  }

  function activatePanel(element: Element) {
    leavingPanels.delete(element)
    ;(element as HTMLElement).inert = false
  }

  function deactivatePanel(element: Element) {
    leavingPanels.add(element)
    ;(element as HTMLElement).inert = true
  }

  function finishPanelClose(element: Element) {
    leavingPanels.delete(element)
    if (panel.value || leavingPanels.size) return
    document.body.classList.remove('has-overlay')
    if (panelTrigger?.isConnected && panelTrigger.getClientRects().length)
      panelTrigger.focus({ preventScroll: true })
    else
      options.header.value
        ?.querySelector<HTMLAnchorElement>('.wordmark')
        ?.focus({ preventScroll: true })
    if (pendingCartEvent) {
      options.openCart(pendingCartEvent)
      pendingCartEvent = null
    }
  }

  watch(panel, async (next) => {
    if (!import.meta.client) return
    if (next) document.body.classList.add('has-overlay')
    await nextTick()
    if (next !== panel.value) return
    if (next === 'menu') menuPanel.value?.focus({ preventScroll: true })
    if (next === 'search') searchPanel.value?.focus({ preventScroll: true })
  })

  watch(options.desktopViewport, (desktop) => {
    if (desktop && panel.value === 'menu') closePanel()
  })

  watch(
    () => route.fullPath,
    () => {
      pendingCartEvent = null
      closePanel()
    },
  )

  onMounted(() => document.addEventListener('keydown', onKeydown))
  onUnmounted(() => {
    document.removeEventListener('keydown', onKeydown)
    document.body.classList.remove('has-overlay')
    pendingCartEvent = null
    leavingPanels.clear()
  })

  return {
    panel,
    backdropPanel,
    desktopNavigation,
    drawerNavigation,
    menuPanel,
    searchPanel,
    searchInput,
    searchQuery,
    searchResults,
    closePanel,
    openPanel,
    requestCart,
    clearSearch,
    activatePanel,
    deactivatePanel,
    finishPanelClose,
  }
}
