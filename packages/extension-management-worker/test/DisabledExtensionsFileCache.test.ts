/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */

import { afterEach, beforeEach, expect, jest, test } from '@jest/globals'
import { PlatformType } from '@lvce-editor/constants'
import { type DisposableMockRpc, FileSystemWorker, RendererWorker, SharedProcess } from '@lvce-editor/rpc-registry'
import * as DisabledExtensionsFileCache from '../src/parts/DisabledExtensionsFileCache/DisabledExtensionsFileCache.ts'
import * as ExtensionFileWatcher from '../src/parts/ExtensionFileWatcher/ExtensionFileWatcher.ts'
import * as ExtensionsState from '../src/parts/ExtensionsState/ExtensionsState.ts'
import * as ExtensionStorage from '../src/parts/ExtensionStorage/ExtensionStorage.ts'
import { getExtensionEnablement } from '../src/parts/GetExtensionEnablement/GetExtensionEnablement.ts'
import { invalidateExtensionsCache } from '../src/parts/InvalidateExtensionsCache/InvalidateExtensionsCache.ts'
import { uninstallExtension } from '../src/parts/UninstallExtension/UninstallExtension.ts'

const parentUri = 'file:///data/lvce%20oss'
const folderUri = `${parentUri}/extensions`
const uri = `${folderUri}/disabled-extensions.json`

const watch = jest.fn(async (_id: string, _options: unknown): Promise<void> => {})
const unwatch = jest.fn(async (_id: string): Promise<void> => {})
const readFile = jest.fn(async (_uri: string): Promise<string> => '')
const state: { content: string | undefined; folders: Set<string>; mocks: DisposableMockRpc[]; now: number } = {
  content: undefined,
  folders: new Set(),
  mocks: [],
  now: 0,
}

const serialize = (...ids: readonly string[]): string => JSON.stringify({ disabledExtensions: ids, enabledExtensions: [] })

const lookup = async (): Promise<readonly string[]> => {
  const { disabledIds } = await getExtensionEnablement(ExtensionsState.get(), PlatformType.Electron)
  return disabledIds
}

const flush = async (): Promise<void> => {
  const { promise, resolve } = Promise.withResolvers<void>()
  setImmediate(resolve)
  await promise
}

const startWatching = async (): Promise<string> => {
  await lookup()
  await flush()
  readFile.mockClear()
  return watch.mock.calls.at(-1)![0]
}

beforeEach(() => {
  ExtensionsState.reset()
  state.content = serialize('one')
  state.folders = new Set([folderUri, parentUri])
  state.now = 1_000_000
  jest.spyOn(Date, 'now').mockImplementation(() => state.now)
  watch.mockReset()
  unwatch.mockReset()
  readFile.mockReset()
  readFile.mockImplementation(async () => state.content!)
  state.mocks = [
    RendererWorker.registerMockRpc({
      'ExtensionManagement.handleExtensionsCacheInvalidated'() {},
      'FileWatcher.disposeExtension': unwatch,
      'FileWatcher.watchExtension': watch,
      'WebView.compatSharedProcessInvoke': () => uri,
    }),
    FileSystemWorker.registerMockRpc({
      'FileSystem.exists': (path: string) => (path === uri ? state.content !== undefined : state.folders.has(path)),
      'FileSystem.readFile': readFile,
    }),
  ]
})

afterEach(() => {
  for (const mock of state.mocks) {
    mock[Symbol.dispose]()
  }
  jest.restoreAllMocks()
})

const mockSharedProcess = (commandMap: Parameters<typeof SharedProcess.registerMockRpc>[0]): void => {
  state.mocks.push(SharedProcess.registerMockRpc(commandMap))
}

test('watches the file and its folder', async () => {
  await startWatching()
  expect(watch).toHaveBeenCalledTimes(1)
  expect(watch).toHaveBeenCalledWith(expect.any(String), {
    childNames: ['disabled-extensions.json', 'extensions'],
    depth: 0,
    exclude: [],
    roots: [folderUri, parentUri],
  })
})

test('lookups share one read while the watch starts and one after it is ready', async () => {
  const { promise, resolve } = Promise.withResolvers<void>()
  watch.mockImplementation(async () => promise)
  expect(await Promise.all([lookup(), lookup(), lookup()])).toStrictEqual([['one'], ['one'], ['one']])
  expect(await lookup()).toStrictEqual(['one'])
  expect(readFile).toHaveBeenCalledTimes(1)

  // Not reported, because the watch was not ready yet.
  state.content = serialize('two')
  resolve()
  await flush()
  expect(await Promise.all([lookup(), lookup()])).toStrictEqual([['two'], ['two']])
  for (let i = 0; i < 5; i++) {
    expect(await lookup()).toStrictEqual(['two'])
  }
  expect(readFile).toHaveBeenCalledTimes(2)
})

test('a watch that does not become ready stops lookups from using an old read', async () => {
  watch.mockImplementation(async () => Promise.withResolvers<void>().promise)
  expect(await lookup()).toStrictEqual(['one'])
  state.content = serialize('two')
  state.now += 2000
  expect(await lookup()).toStrictEqual(['two'])
  state.content = serialize('three')
  expect(await lookup()).toStrictEqual(['three'])
})

test('a missing file is cached until it is created', async () => {
  state.content = undefined
  const id = await startWatching()
  const [, files] = state.mocks
  expect(await lookup()).toStrictEqual([])
  const count = files.invocations.length
  expect(await lookup()).toStrictEqual([])
  expect(files.invocations).toHaveLength(count)

  state.content = serialize('two')
  await ExtensionFileWatcher.handleEvent(id, { eventName: 'add', uri })
  expect(await lookup()).toStrictEqual(['two'])
  expect(watch).toHaveBeenCalledTimes(1)
})

test('editing and deleting the file outside of this window is picked up', async () => {
  const id = await startWatching()
  expect(await lookup()).toStrictEqual(['one'])
  state.content = serialize('two')
  await ExtensionFileWatcher.handleEvent(id, { eventName: 'change', uri })
  expect(await lookup()).toStrictEqual(['two'])
  state.content = undefined
  await ExtensionFileWatcher.handleEvent(id, { eventName: 'unlink', uri })
  expect(await lookup()).toStrictEqual([])
  expect(watch).toHaveBeenCalledTimes(1)
})

test('a read that started before a change is not kept', async () => {
  const id = await startWatching()
  const { promise, resolve } = Promise.withResolvers<string>()
  readFile.mockImplementationOnce(async () => promise)
  const oldLookup = lookup()
  await flush()
  state.content = serialize('two')
  await ExtensionFileWatcher.handleEvent(id, { eventName: 'change', uri })
  expect(await lookup()).toStrictEqual(['two'])
  resolve(serialize('one'))
  expect(await oldLookup).toStrictEqual(['one'])
  expect(await lookup()).toStrictEqual(['two'])
  expect(readFile).toHaveBeenCalledTimes(2)
})

test('failed reads and invalid content are not cached', async () => {
  await startWatching()
  readFile.mockRejectedValueOnce(new Error('read failed'))
  readFile.mockResolvedValueOnce('{')
  expect(await lookup()).toStrictEqual([])
  expect(await lookup()).toStrictEqual([])
  expect(await lookup()).toStrictEqual(['one'])
  expect(await lookup()).toStrictEqual(['one'])
  expect(readFile).toHaveBeenCalledTimes(3)
})

test('enable and disable are visible to the next lookup, also when the request fails', async () => {
  await startWatching()
  mockSharedProcess({
    'ExtensionManagement.disable'(id: string) {
      state.content = serialize('one', id)
    },
    'ExtensionManagement.enable'() {
      state.content = serialize()
      throw new Error('connection lost')
    },
  })
  expect(await lookup()).toStrictEqual(['one'])
  await ExtensionStorage.disableExtension2('two', PlatformType.Electron)
  expect(await lookup()).toStrictEqual(['one', 'two'])
  await expect(ExtensionStorage.enableExtension2('one', PlatformType.Electron)).rejects.toThrow('connection lost')
  expect(await lookup()).toStrictEqual([])
})

test('uninstall is visible to the next lookup, also when the request fails', async () => {
  await startWatching()
  let fail = false
  mockSharedProcess({
    'ExtensionManagement.uninstall'(id: string) {
      state.content = serialize(id)
      if (fail) {
        throw new Error('connection lost')
      }
    },
  })
  expect(await lookup()).toStrictEqual(['one'])
  await uninstallExtension('two')
  expect(await lookup()).toStrictEqual(['two'])
  fail = true
  await expect(uninstallExtension('three')).rejects.toThrow('connection lost')
  expect(await lookup()).toStrictEqual(['three'])
})

test('invalidating the extensions cache reads the file again', async () => {
  await startWatching()
  await lookup()
  await invalidateExtensionsCache()
  await lookup()
  expect(readFile).toHaveBeenCalledTimes(2)
})

test.each([
  { eventName: 'unlink', uri: folderUri },
  { error: { message: 'Shared process disconnected' }, eventName: 'error', uri: '' },
])('starts a new watch after the old one ended %#', async (event) => {
  const id = await startWatching()
  await lookup()
  await ExtensionFileWatcher.handleEvent(id, event)
  expect(unwatch).toHaveBeenCalledWith(id)
  state.content = serialize('two')
  expect(await lookup()).toStrictEqual(['two'])
  await flush()
  expect(watch).toHaveBeenCalledTimes(2)

  // The old watch can no longer change anything.
  await lookup()
  readFile.mockClear()
  await ExtensionFileWatcher.handleEvent(id, { eventName: 'change', uri })
  await lookup()
  expect(readFile).not.toHaveBeenCalled()
})

test('an event while the watch starts disposes that watch', async () => {
  const { promise, resolve } = Promise.withResolvers<void>()
  watch.mockImplementationOnce(async () => promise)
  await lookup()
  await flush()
  const id = watch.mock.calls[0][0]
  await ExtensionFileWatcher.handleEvent(id, { eventName: 'change', uri: folderUri })
  unwatch.mockClear()
  resolve()
  await flush()
  expect(unwatch).toHaveBeenCalledWith(id)
  await startWatching()
  expect(watch).toHaveBeenCalledTimes(2)
  await lookup()
  await lookup()
  expect(readFile).toHaveBeenCalledTimes(1)
})

test('watches the closest existing folder until the extensions folder is created', async () => {
  state.content = undefined
  state.folders = new Set(['file:///data'])
  const id = await startWatching()
  expect(watch).toHaveBeenCalledWith(id, { childNames: ['lvce oss'], depth: 0, exclude: [], roots: ['file:///data'] })
  expect(await lookup()).toStrictEqual([])

  state.content = serialize('two')
  state.folders = new Set([folderUri, parentUri])
  await ExtensionFileWatcher.handleEvent(id, { eventName: 'add', uri: parentUri })
  expect(await lookup()).toStrictEqual(['two'])
  await flush()
  expect(watch).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ roots: [folderUri, parentUri] }))
})

test('does not trust a watch when the folder was created while it started', async () => {
  state.folders = new Set([parentUri])
  watch.mockImplementationOnce(async () => {
    state.folders.add(folderUri)
  })
  const id = await startWatching()
  expect(unwatch).toHaveBeenCalledWith(id)
  await lookup()
  await lookup()
  expect(readFile).toHaveBeenCalledTimes(2)
})

test('reads every time while watching is unavailable and tries again later', async () => {
  watch.mockRejectedValueOnce(new Error('command not found'))
  await startWatching()
  expect(await lookup()).toStrictEqual(['one'])
  state.content = serialize('two')
  expect(await Promise.all([lookup(), lookup()])).toStrictEqual([['two'], ['two']])
  expect(readFile).toHaveBeenCalledTimes(2)
  expect(watch).toHaveBeenCalledTimes(1)

  state.now += 10_000
  await startWatching()
  expect(watch).toHaveBeenCalledTimes(2)
  await lookup()
  await lookup()
  expect(readFile).toHaveBeenCalledTimes(1)
})

test('does not watch when no folder exists', async () => {
  state.folders = new Set()
  await lookup()
  await flush()
  expect(watch).not.toHaveBeenCalled()
  expect(await lookup()).toStrictEqual(['one'])
})

test('a new renderer connection does not use the old value', async () => {
  await startWatching()
  await lookup()
  state.content = serialize('two')
  state.mocks.push(RendererWorker.registerMockRpc({ 'FileWatcher.watchExtension': watch, 'WebView.compatSharedProcessInvoke': () => uri }))
  expect(await lookup()).toStrictEqual(['two'])
})

test('invalidating without a renderer connection or a lookup does nothing', () => {
  expect(() => DisabledExtensionsFileCache.invalidate()).not.toThrow()
})
