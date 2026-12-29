import { afterEach, beforeEach, expect, jest, test } from '@jest/globals'
import { PlatformType } from '@lvce-editor/constants'
import { RendererWorker, SharedProcess } from '@lvce-editor/rpc-registry'
import { commandMap } from '../src/parts/CommandMap/CommandMap.ts'
import * as ExtensionsState from '../src/parts/ExtensionsState/ExtensionsState.ts'
import * as NlsMessages from '../src/parts/NlsMessages/NlsMessages.ts'

/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */
const uri = 'https://example.com/extension'
const manifest = { commands: [{ id: 'a.run', label: '<nls.run>' }], id: 'a', name: '<nls.name>', path: uri, uri }

const state: { language: string; warnings: string[] } = {
  language: 'de',
  warnings: [],
}

beforeEach(() => {
  ExtensionsState.reset()
  NlsMessages.clear()
  state.language = 'de'
  state.warnings = []
  jest.spyOn(console, 'warn').mockImplementation((message: string) => {
    state.warnings.push(message)
  })
})

afterEach(() => {
  jest.restoreAllMocks()
})

const mockFetch = (responses: Readonly<Partial<Record<string, () => Response>>>) => {
  return jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    const respond = responses[(url as string).slice(`${uri}/nls/`.length)]
    return respond ? respond() : new Response('', { status: 404 })
  })
}

const registerRenderer = (commands: Readonly<Record<string, (path: string) => unknown>> = {}) => {
  return RendererWorker.registerMockRpc({
    'Preferences.get': () => state.language,
    ...commands,
  })
}

const registerSharedProcess = (extensions: readonly unknown[]) => {
  return SharedProcess.registerMockRpc({
    'ExtensionManagement.getAllExtensions': async () => extensions,
    'ExtensionManagement.getExtensionsEtag': async () => '1',
  })
}

const getExtensions = (fields?: readonly string[]) => commandMap['Extensions.getAllExtensions']('/assets', PlatformType.Test, fields)

const getCommands = (hash: string | null) => commandMap['Extensions.getQuickPickCommands']('/assets', PlatformType.Test, hash)

test('translates per key and falls back to English', async () => {
  using _renderer = registerRenderer()
  using _shared = registerSharedProcess([manifest])
  mockFetch({
    'de.json': () => Response.json({ name: '[de] Extension' }),
    'en.json': () => Response.json({ name: 'Extension', run: 'Run' }),
  })
  await expect(getExtensions()).resolves.toStrictEqual([{ ...manifest, commands: [{ id: 'a.run', label: 'Run' }], name: '[de] Extension' }])
  expect(state.warnings).toStrictEqual([])
})

test('translates requested fields without exposing the uri', async () => {
  using _renderer = registerRenderer()
  using _shared = registerSharedProcess([manifest])
  mockFetch({ 'de.json': () => Response.json({ name: '[de] Extension' }) })
  await expect(getExtensions(['name'])).resolves.toStrictEqual([{ name: '[de] Extension' }])
})

test('reads each nls file once and applies a language change to cached manifests', async () => {
  using _renderer = registerRenderer()
  using shared = registerSharedProcess([manifest])
  const fetchSpy = mockFetch({
    'de.json': () => Response.json({ name: '[de] Extension' }),
    'en.json': () => Response.json({ name: 'Extension' }),
  })
  await expect(getExtensions(['name'])).resolves.toStrictEqual([{ name: '[de] Extension' }])
  await expect(getExtensions(['name'])).resolves.toStrictEqual([{ name: '[de] Extension' }])
  expect(fetchSpy).toHaveBeenCalledTimes(2)
  state.language = 'en'
  await expect(getExtensions(['name'])).resolves.toStrictEqual([{ name: 'Extension' }])
  expect(fetchSpy).toHaveBeenCalledTimes(2)
  expect(shared.invocations.filter(([method]) => method === 'ExtensionManagement.getAllExtensions')).toHaveLength(1)
})

test('reads nls files again after the extensions cache was cleared', async () => {
  using _renderer = registerRenderer()
  using _shared = registerSharedProcess([manifest])
  const fetchSpy = mockFetch({ 'de.json': () => Response.json({ name: 'Alt' }) })
  await expect(getExtensions(['name'])).resolves.toStrictEqual([{ name: 'Alt' }])
  fetchSpy.mockImplementation(async () => Response.json({ name: 'Neu' }))
  ExtensionsState.clearAllCachedExtensions()
  await expect(getExtensions(['name'])).resolves.toStrictEqual([{ name: 'Neu' }])
})

test('does not read preferences or nls files without placeholders', async () => {
  using renderer = registerRenderer()
  const plain = { id: 'plain', name: 'Plain %name%', path: uri, uri }
  using _shared = registerSharedProcess([plain, null])
  const fetchSpy = mockFetch({})
  const result = await getExtensions()
  expect(result[0]).toBe(plain)
  expect(result[1]).toBeNull()
  expect(fetchSpy).not.toHaveBeenCalled()
  expect(renderer.invocations).toStrictEqual([])
})

test.each([
  ['invalid json', (): Response => new Response('{ "name": ')],
  ['empty file', (): Response => new Response('')],
  ['array', (): Response => Response.json(['name'])],
  ['null', (): Response => Response.json(null)],
  ['server error', (): Response => new Response('', { status: 500 })],
  ['server error with status text', (): Response => new Response('', { status: 500, statusText: 'Internal Server Error' })],
  [
    'network error',
    (): Response => {
      throw new TypeError('Failed to fetch')
    },
  ],
])('falls back to English and warns once - %s', async (_name, respond) => {
  using _renderer = registerRenderer()
  using _shared = registerSharedProcess([manifest])
  mockFetch({ 'de.json': respond, 'en.json': () => Response.json({ name: 'Extension' }) })
  await expect(getExtensions(['name'])).resolves.toStrictEqual([{ name: 'Extension' }])
  await expect(getExtensions(['name'])).resolves.toStrictEqual([{ name: 'Extension' }])
  expect(state.warnings).toHaveLength(1)
  expect(state.warnings[0]).toContain(`Failed to load nls file ${uri}/nls/de.json`)
})

test('ignores values that are not strings and inherited properties', async () => {
  using _renderer = registerRenderer()
  using _shared = registerSharedProcess([{ ...manifest, description: '<nls.toString>' }])
  mockFetch({ 'de.json': () => Response.json({ name: 1 }), 'en.json': () => Response.json({ name: 'Extension' }) })
  await expect(getExtensions(['name', 'description'])).resolves.toStrictEqual([{ description: '<nls.toString>', name: 'Extension' }])
})

test('a broken extension does not affect other extensions', async () => {
  using _renderer = registerRenderer()
  const healthyUri = 'https://example.com/healthy'
  using _shared = registerSharedProcess([manifest, { ...manifest, id: 'b', path: healthyUri, uri: healthyUri }])
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url) => ((url as string).startsWith(healthyUri) ? Response.json({ name: '[de] Healthy' }) : new Response('{')))
  await expect(getExtensions(['id', 'name'])).resolves.toStrictEqual([
    { id: 'a', name: '<nls.name>' },
    { id: 'b', name: '[de] Healthy' },
  ])
})

test('reads nls files of extensions on disk through the file system', async () => {
  const fileUri = 'file:///test/extension'
  using renderer = registerRenderer({
    'FileSystem.readJson'(path: string) {
      if (path.endsWith('de.json')) {
        return { name: '[de] Extension' }
      }
      throw Object.assign(new Error('File not found'), { code: 'ENOENT' })
    },
  })
  using _shared = registerSharedProcess([{ ...manifest, path: '/test/extension', uri: fileUri }])
  await expect(getExtensions(['name'])).resolves.toStrictEqual([{ name: '[de] Extension' }])
  expect(renderer.invocations).toContainEqual(['FileSystem.readJson', `${fileUri}/nls/de.json`])
  expect(state.warnings).toStrictEqual([])
})

test('localizes quick pick commands and changes their hash with the language', async () => {
  using _renderer = registerRenderer()
  using _shared = registerSharedProcess([manifest])
  mockFetch({ 'de.json': () => Response.json({ run: '[de] Run' }), 'en.json': () => Response.json({ run: 'Run' }) })
  const german = (await getCommands(null)) as { readonly hash: string }
  expect(german).toMatchObject({ commands: [{ id: 'a.run', label: '[de] Run' }] })
  await expect(getCommands(german.hash)).resolves.toMatchObject({ matchesCache: true })
  state.language = 'en'
  await expect(getCommands(german.hash)).resolves.toMatchObject({ commands: [{ id: 'a.run', label: 'Run' }], matchesCache: false })
})
