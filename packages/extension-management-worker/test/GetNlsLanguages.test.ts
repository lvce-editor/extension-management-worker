import { afterEach, expect, jest, test } from '@jest/globals'
import { RendererWorker } from '@lvce-editor/rpc-registry'
import { getLanguageCandidates, getNlsLanguages } from '../src/parts/GetNlsLanguages/GetNlsLanguages.ts'

afterEach(() => {
  jest.restoreAllMocks()
})

const getLanguagesForPreference = async (preference: unknown): Promise<readonly string[]> => {
  using rpc = RendererWorker.registerMockRpc({
    'Preferences.get': () => preference,
  })
  const languages = await getNlsLanguages()
  expect(rpc.invocations).toStrictEqual([['Preferences.get', 'workbench.language']])
  return languages
}

test('getLanguageCandidates - goes from most specific to English', () => {
  expect(getLanguageCandidates('zh-Hant-TW')).toStrictEqual(['zh-Hant-TW', 'zh-Hant', 'zh', 'en'])
  expect(getLanguageCandidates('en-GB')).toStrictEqual(['en-GB', 'en'])
  expect(getLanguageCandidates('')).toStrictEqual(['en'])
})

test('getNlsLanguages - uses the configured language', async () => {
  await expect(getLanguagesForPreference('pt-br')).resolves.toStrictEqual(['pt-BR', 'pt', 'en'])
})

test.each(['', undefined, null, 1, '../../secret', 'not a language'])('getNlsLanguages - uses the browser language for %p', async (preference) => {
  jest.spyOn(globalThis.navigator, 'language', 'get').mockReturnValue('fr-CA')
  await expect(getLanguagesForPreference(preference)).resolves.toStrictEqual(['fr-CA', 'fr', 'en'])
})

test('getNlsLanguages - uses the browser language when preferences are not available', async () => {
  jest.spyOn(globalThis.navigator, 'language', 'get').mockReturnValue('de')
  using _rpc = RendererWorker.registerMockRpc({
    'Preferences.get': () => {
      throw new Error('not available')
    },
  })
  await expect(getNlsLanguages()).resolves.toStrictEqual(['de', 'en'])
})
