import type { DisposableMockRpc } from '@lvce-editor/rpc-registry'
import { afterEach, beforeEach, expect, test } from '@jest/globals'
import { PlatformType } from '@lvce-editor/constants'
import { RendererWorker, SharedProcess } from '@lvce-editor/rpc-registry'
import { checkForExtensionChanges } from '../src/parts/CheckForExtensionChanges/CheckForExtensionChanges.ts'
import * as ExtensionsState from '../src/parts/ExtensionsState/ExtensionsState.ts'
import { getAllExtensionsWithState } from '../src/parts/GetAllExtensionsWithState/GetAllExtensionsWithState.ts'

interface FakeExtensionsFolder {
  etag: unknown
  extensions: readonly { readonly id: string; readonly isolated: boolean }[]
}

const state: {
  folder: FakeExtensionsFolder
  rendererWorker: DisposableMockRpc | undefined
  sharedProcess: DisposableMockRpc | undefined
} = {
  folder: { etag: 'etag-1', extensions: [] },
  rendererWorker: undefined,
  sharedProcess: undefined,
}

const sampleExtension = { id: 'sample.extension', isolated: true }
const installedExtension = { id: 'installed.extension', isolated: true }

const getSharedProcess = (): DisposableMockRpc => {
  if (!state.sharedProcess) {
    throw new Error('Missing shared process')
  }
  return state.sharedProcess
}

const getRendererWorker = (): DisposableMockRpc => {
  if (!state.rendererWorker) {
    throw new Error('Missing renderer worker')
  }
  return state.rendererWorker
}

const registerSharedProcess = (supportsEtag = true): void => {
  state.sharedProcess?.[Symbol.dispose]()
  state.sharedProcess = SharedProcess.registerMockRpc({
    'ExtensionManagement.getAllExtensions'() {
      return state.folder.extensions
    },
    ...(supportsEtag && {
      'ExtensionManagement.getExtensionsEtag'() {
        return state.folder.etag
      },
    }),
  })
}

const getAllExtensions = (applicationId?: string): Promise<unknown> => {
  return getAllExtensionsWithState(ExtensionsState.get(applicationId), '/assets', PlatformType.Test)
}

const getDiscoveryCount = (): number => {
  return getSharedProcess().invocations.filter(([method]) => method === 'ExtensionManagement.getAllExtensions').length
}

beforeEach(() => {
  ExtensionsState.reset()
  ExtensionsState.setPlatform(PlatformType.Test)
  state.folder = { etag: 'etag-1', extensions: [sampleExtension] }
  state.rendererWorker = RendererWorker.registerMockRpc({
    'ExtensionManagement.handleExtensionsCacheInvalidated'() {},
  })
  registerSharedProcess()
})

afterEach(() => {
  state.rendererWorker?.[Symbol.dispose]()
  state.rendererWorker = undefined
  state.sharedProcess?.[Symbol.dispose]()
  state.sharedProcess = undefined
})

test('does not query the shared process when no extensions are cached', async () => {
  await expect(checkForExtensionChanges()).resolves.toBe(false)

  expect(getSharedProcess().invocations).toStrictEqual([])
  expect(getRendererWorker().invocations).toStrictEqual([])
})

test('records the extensions etag before discovering extensions', async () => {
  await getAllExtensions()

  expect(getSharedProcess().invocations).toStrictEqual([['ExtensionManagement.getExtensionsEtag'], ['ExtensionManagement.getAllExtensions']])
})

test('keeps cached extensions while the extensions folder is unchanged', async () => {
  await getAllExtensions()

  await expect(checkForExtensionChanges()).resolves.toBe(false)
  await expect(checkForExtensionChanges()).resolves.toBe(false)
  await expect(getAllExtensions()).resolves.toStrictEqual([sampleExtension])

  expect(getDiscoveryCount()).toBe(1)
  expect(getRendererWorker().invocations).toStrictEqual([])
})

test('invalidates cached extensions after an extension was installed by another process', async () => {
  await expect(getAllExtensions()).resolves.toStrictEqual([sampleExtension])
  state.folder = { etag: 'etag-2', extensions: [sampleExtension, installedExtension] }

  await expect(checkForExtensionChanges()).resolves.toBe(true)
  await expect(getAllExtensions()).resolves.toStrictEqual([sampleExtension, installedExtension])

  expect(getDiscoveryCount()).toBe(2)
  expect(getRendererWorker().invocations).toStrictEqual([['ExtensionManagement.handleExtensionsCacheInvalidated']])
  await expect(checkForExtensionChanges()).resolves.toBe(false)
})

test('detects changes for application discovery caches', async () => {
  ExtensionsState.createApplication('check-for-changes-test', PlatformType.Test, [])
  try {
    await getAllExtensions('check-for-changes-test')
    state.folder = { etag: 'etag-2', extensions: [sampleExtension, installedExtension] }

    await expect(checkForExtensionChanges()).resolves.toBe(true)
    await getAllExtensions('check-for-changes-test')

    expect(getDiscoveryCount()).toBe(2)
  } finally {
    ExtensionsState.removeApplication('check-for-changes-test')
  }
})

test('concurrent checks share one etag request', async () => {
  await getAllExtensions()
  state.folder = { etag: 'etag-2', extensions: [sampleExtension, installedExtension] }

  const results = await Promise.all([checkForExtensionChanges(), checkForExtensionChanges()])

  expect(results).toStrictEqual([true, true])
  expect(getSharedProcess().invocations.filter(([method]) => method === 'ExtensionManagement.getExtensionsEtag')).toHaveLength(2)
  expect(getRendererWorker().invocations).toStrictEqual([['ExtensionManagement.handleExtensionsCacheInvalidated']])
})

test('is compatible with shared processes without an extensions etag', async () => {
  registerSharedProcess(false)

  await expect(getAllExtensions()).resolves.toStrictEqual([sampleExtension])
  await expect(checkForExtensionChanges()).resolves.toBe(false)

  expect(getSharedProcess().invocations).toStrictEqual([['ExtensionManagement.getExtensionsEtag'], ['ExtensionManagement.getAllExtensions']])
})

test('ignores an extensions etag that is not a string', async () => {
  state.folder = { etag: 42, extensions: [sampleExtension] }

  await getAllExtensions()
  await expect(checkForExtensionChanges()).resolves.toBe(false)

  expect(getDiscoveryCount()).toBe(1)
})

test('does not invalidate when the current extensions etag is unavailable', async () => {
  await getAllExtensions()
  state.folder = { etag: undefined, extensions: [sampleExtension, installedExtension] }

  await expect(checkForExtensionChanges()).resolves.toBe(false)

  expect(getRendererWorker().invocations).toStrictEqual([])
})
