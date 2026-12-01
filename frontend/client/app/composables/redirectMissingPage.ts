import { setResponseHeader } from 'h3'
import { fetchSeoRedirect } from '~/services/seoRedirects'

const legacyPath = /^\/[a-z0-9]+(?:[-._/][a-z0-9]+)*$/

export async function redirectMissingPage(): Promise<boolean> {
  const { path, fullPath } = useRoute()
  const source = path.replace(/\/$/, '')
  const app = useNuxtApp()
  const event = useRequestEvent()
  if (
    source.length > 1024 ||
    !legacyPath.test(source) ||
    (event && event.method !== 'GET' && event.method !== 'HEAD') ||
    (import.meta.client && app.isHydrating && app.payload.serverRendered)
  )
    return false

  const router = useRouter()
  const { requestBase } = usePublicApiConfig()
  const target = await fetchSeoRedirect(source, requestBase)
  if (!target || target === source) return false
  const current = import.meta.client
    ? router.currentRoute.value
    : { path, fullPath }
  if (current.path !== path) return false

  const suffix = current.fullPath.slice(path.length)
  if (event) setResponseHeader(event, 'Cache-Control', 'no-store')
  await app.runWithContext(() =>
    navigateTo(target + suffix, { redirectCode: 301, replace: true }),
  )
  return true
}
