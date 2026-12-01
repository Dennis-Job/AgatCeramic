import { canonicalPath } from '#shared/utils/pageUrls'

export async function fetchSeoRedirect(
  path: string,
  requestBase: string,
): Promise<string | null> {
  try {
    const response = await $fetch<{ data?: { target_path?: unknown } }>(
      new URL('seo/redirect', requestBase.replace(/\/?$/, '/')).toString(),
      { query: { path }, retry: 0, timeout: 3000 },
    )
    return canonicalPath(response?.data?.target_path)
  } catch {
    return null
  }
}
