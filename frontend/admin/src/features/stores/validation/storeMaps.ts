import {
  storeMapProviders,
  type StoreForm,
  type StoreMapEmbeds,
  type StoreMapProvider,
} from '../types/store.types'

export function normalizeStoreMaps(
  input: StoreForm['map_embeds'],
): StoreMapEmbeds {
  const maps: StoreMapEmbeds = {}
  for (const provider of Object.keys(storeMapProviders) as StoreMapProvider[]) {
    let url = input[provider].trim()
    if (url.startsWith('<')) {
      // Template contents are inert and stay detached from the document.
      const template = document.createElement('template')
      template.innerHTML = url
      url =
        template.content
          .querySelector('iframe[src]')
          ?.getAttribute('src')
          ?.trim() ?? ''
      if (!url) {
        throw new Error(
          `Вставьте код встраивания с адресом карты сервиса ${storeMapProviders[provider]}.`,
        )
      }
    }
    maps[provider] = url || null
  }
  return maps
}
