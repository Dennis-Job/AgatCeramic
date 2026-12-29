import path from 'node:path'

export function resolveImport(file, specifier) {
  if (specifier.startsWith('.'))
    return path.posix.normalize(
      path.posix.join(path.posix.dirname(file), specifier),
    )
  if (file.startsWith('frontend/client/')) {
    if (/^(~|@)\//.test(specifier))
      return path.posix.normalize(`frontend/client/app/${specifier.slice(2)}`)
    if (/^(~~|@@)\//.test(specifier))
      return path.posix.normalize(`frontend/client/${specifier.slice(3)}`)
  }
  return specifier
}

export function forbiddenDependency(file, specifier) {
  const target = resolveImport(file, specifier)
  if (file.startsWith('frontend/shared/')) {
    if (
      /^frontend\/(admin|client)\//.test(target) ||
      /^(vue(?:\/|$)|vue-router(?:\/|$)|vue-demi(?:\/|$)|pinia(?:\/|$)|@(?:vue|vueuse|pinia|nuxt|nuxtjs)\/|nuxt(?:\/|$)|ofetch(?:\/|$)|axios(?:\/|$)|#(?:app|imports|components|build)(?:\/|$))/.test(
        target,
      )
    ) {
      return 'Shared runtime must remain independent of frameworks, HTTP, state and applications'
    }
  }
  const owner = file.match(/^frontend\/(admin|client)\//)?.[1]
  if (
    owner &&
    target.startsWith(`frontend/${owner === 'admin' ? 'client' : 'admin'}/`)
  ) {
    return 'Admin and Client must build independently; their UI kits are separate'
  }
  if (
    /\/components\/(ui|shared)\//.test(file) &&
    /\/(features|stores)\//.test(target)
  ) {
    return 'Shared UI must not depend on domain features or business stores'
  }
  if (/\/services\//.test(file) && /\.vue$|\/components\//.test(target)) {
    return 'Transport services must not depend on Vue components'
  }
  return null
}

export function crossFeatureReview(file, specifier) {
  const target = resolveImport(file, specifier)
  const feature = file.match(/^frontend\/admin\/src\/features\/([^/]+)\//)?.[1]
  const destination = target.match(
    /^frontend\/admin\/src\/features\/([^/]+)\/([^/]+)\//,
  )
  if (
    feature &&
    destination &&
    feature !== destination[1] &&
    !['services', 'types'].includes(destination[2])
  ) {
    return 'Review public feature boundary outside services/types; approved domain editors may be reused'
  }
  return null
}
