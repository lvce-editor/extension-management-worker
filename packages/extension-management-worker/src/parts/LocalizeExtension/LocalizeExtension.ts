import type { DiscoveredExtension } from '../DiscoveredExtension/DiscoveredExtension.ts'
import { getNlsLanguages } from '../GetNlsLanguages/GetNlsLanguages.ts'
import * as NlsMessages from '../NlsMessages/NlsMessages.ts'
import * as NlsPlaceholder from '../NlsPlaceholder/NlsPlaceholder.ts'

export interface LocalizableExtension {
  readonly baseUri: string
  // The requested part of the manifest, which does not necessarily include its location.
  readonly manifest: DiscoveredExtension
}

const localizeExtension = async ({ baseUri, manifest }: LocalizableExtension, languages: readonly string[]): Promise<DiscoveredExtension> => {
  const nlsUri = `${baseUri.replace(/\/$/, '')}/nls`
  const bundles = await Promise.all(languages.map((language) => NlsMessages.getMessages(`${nlsUri}/${language}.json`)))
  const getMessage = (key: string): string | undefined => {
    for (const bundle of bundles) {
      if (Object.hasOwn(bundle, key) && typeof bundle[key] === 'string') {
        return bundle[key]
      }
    }
    return undefined
  }
  return NlsPlaceholder.replacePlaceholders(manifest, getMessage)
}

export const localizeExtensions = async (extensions: readonly LocalizableExtension[]): Promise<readonly DiscoveredExtension[]> => {
  const needsLocalization = extensions.map(({ baseUri, manifest }) => baseUri !== '' && NlsPlaceholder.hasPlaceholder(manifest))
  if (!needsLocalization.includes(true)) {
    return extensions.map(({ manifest }) => manifest)
  }
  const languages = await getNlsLanguages()
  return Promise.all(
    extensions.map(async (extension, index) => (needsLocalization[index] ? localizeExtension(extension, languages) : extension.manifest)),
  )
}
