import { PlatformType } from '@lvce-editor/constants'
import type { DiscoveredExtension } from '../DiscoveredExtension/DiscoveredExtension.ts'
import * as GetRemoteUrl from '../GetRemoteUrl/GetRemoteUrl.ts'

const absoluteUrlRegex = /^[a-z][a-z\d+.-]*:/i
const builtinStaticPathRegex = /(?:^|\/)static\/([a-f\d]{7,40})\/extensions\/([^/]+)$/i

const getBuiltinTokenizerUrl = (extension: DiscoveredExtension, tokenizePath: string): string => {
  if (typeof extension.id !== 'string' || !extension.id.startsWith('builtin.') || typeof extension.path !== 'string') {
    return ''
  }
  const match = builtinStaticPathRegex.exec(extension.path)
  if (!match || match[2] !== extension.id) {
    return ''
  }
  const [, commitHash, extensionId] = match
  return `/${commitHash}/extensions/${extensionId}/${tokenizePath}`
}

export interface LanguageContribution {
  readonly id?: string
  readonly [key: string]: unknown
  readonly tokenize?: unknown
}

export const getLanguagesFromExtension = (extension: DiscoveredExtension | null | undefined, platform: number): readonly LanguageContribution[] => {
  // TODO what if extension is null? should not crash process, handle error gracefully
  // TODO what if extension languages is not of type array?
  // TODO what if language is null?
  if (!extension?.languages) {
    return []
  }
  const extensionPath = extension.path
  const getLanguageFromExtension = (language: LanguageContribution): LanguageContribution => {
    if (language.tokenize) {
      if (typeof language.tokenize !== 'string') {
        console.warn(`[info] ${language.id}: language.tokenize must be of type string but was of type ${typeof language.tokenize}`)
        return {
          ...language,
          extensionPath,
          tokenize: '',
        }
      }
      const relativePath = `${extensionPath}/${language.tokenize}`
      const builtinTokenizerUrl = getBuiltinTokenizerUrl(extension, language.tokenize)
      const webTokenizerUrl = absoluteUrlRegex.test(language.tokenize) ? language.tokenize : relativePath
      const absolutePath = builtinTokenizerUrl || (platform === PlatformType.Web ? webTokenizerUrl : GetRemoteUrl.getRemoteUrl(relativePath))

      return {
        ...language,
        extensionPath,
        tokenize: absolutePath,
      }
    }
    return language
  }
  return (extension.languages as readonly LanguageContribution[]).map(getLanguageFromExtension)
}
