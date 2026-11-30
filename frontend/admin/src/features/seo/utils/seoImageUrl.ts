import { contentImageUrl } from '../../media/utils/contentImageUrl'

const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1'

export function seoImageUrl(url: string | null | undefined): string | null {
  if (!url) return null
  if (/^https?:\/\//i.test(url)) return url
  if (!url.startsWith('/') || url.startsWith('//')) return null
  if (url.startsWith('/images/home/') || url.startsWith('/images/page-intro/'))
    return contentImageUrl(url)
  try {
    return new URL(url, apiBaseUrl).href
  } catch {
    return null
  }
}
