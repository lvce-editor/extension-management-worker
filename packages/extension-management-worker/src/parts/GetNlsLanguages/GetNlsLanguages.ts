import * as Preferences from '../Preferences/Preferences.ts'

const defaultLanguage = 'en'

const getConfiguredLanguage = async (): Promise<unknown> => {
  try {
    return await Preferences.getPreference('workbench.language')
  } catch {
    return undefined
  }
}

const getCanonicalLanguage = (language: unknown): string => {
  if (typeof language !== 'string' || !language) {
    return ''
  }
  try {
    return Intl.getCanonicalLocales(language)[0]
  } catch {
    // Not a language tag. It must not become part of a file path.
    return ''
  }
}

// Most specific language first, for example zh-Hant-TW, zh-Hant, zh, en.
export const getLanguageCandidates = (language: string): readonly string[] => {
  const parts = language ? language.split('-') : []
  const candidates = parts.map((_, index) => parts.slice(0, parts.length - index).join('-'))
  return [...new Set([...candidates, defaultLanguage])]
}

export const getNlsLanguages = async (): Promise<readonly string[]> => {
  const configured = getCanonicalLanguage(await getConfiguredLanguage())
  return getLanguageCandidates(configured || getCanonicalLanguage(globalThis.navigator.language))
}
