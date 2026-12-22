import { afterEach, beforeEach, expect, test } from '@jest/globals'
import { PlatformType } from '@lvce-editor/constants'
import { FileSystemWorker, RendererWorker, SharedProcess } from '@lvce-editor/rpc-registry'
import { executeProvidersByEvent } from '../src/parts/ExecuteProvidersByEvent/ExecuteProvidersByEvent.ts'
import * as ExtensionsState from '../src/parts/ExtensionsState/ExtensionsState.ts'
import { getAllExtensionsWithState } from '../src/parts/GetAllExtensionsWithState/GetAllExtensionsWithState.ts'

const isTextDecorationManifest = (manifest: { readonly activation?: readonly string[] }): boolean =>
  Boolean(manifest.activation?.includes('onEditorTextDecoration'))

const getTextDecorationExtensions = () =>
  getAllExtensionsWithState(ExtensionsState.get(), '/assets', PlatformType.Electron, undefined, isTextDecorationManifest)

beforeEach(() => {
  ExtensionsState.reset()
  ExtensionsState.update({ platform: PlatformType.Electron })
})

afterEach(() => {
  ExtensionsState.reset()
})

test('unmatched provider events do not read global or workspace enablement', async () => {
  using renderer = RendererWorker.registerMockRpc({
    'Layout.getAssetDir': () => '/assets',
    'WebView.compatSharedProcessInvoke': () => '/config/disabled.json',
    'Workspace.getPath': () => '',
  })
  using files = FileSystemWorker.registerMockRpc({
    'FileSystem.exists': () => false,
  })
  using shared = SharedProcess.registerMockRpc({
    'ExtensionManagement.getAllExtensions': () => [{ activation: ['onDebug:node'], id: 'debug', isolated: true }],
  })

  for (let index = 0; index < 3; index++) {
    await expect(
      executeProvidersByEvent(ExtensionsState.get(), 'onEditorTextDecoration', 'ExtensionApi.executeEditorTextDecorationProvider', {}),
    ).resolves.toStrictEqual([])
  }
  expect(files.invocations).toStrictEqual([])
  expect(renderer.invocations).toStrictEqual([['Layout.getAssetDir']])
  expect(shared.invocations.filter(([method]) => method === 'ExtensionManagement.getAllExtensions')).toHaveLength(1)
})

test('matching providers keep reading current enablement instead of caching a disabled result', async () => {
  let enabled = false
  using _renderer = RendererWorker.registerMockRpc({
    'WebView.compatSharedProcessInvoke': () => '/config/disabled.json',
    'Workspace.getPath': () => '',
  })
  using files = FileSystemWorker.registerMockRpc({
    'FileSystem.exists': () => true,
    'FileSystem.readFile': () =>
      JSON.stringify({ disabledExtensions: enabled ? [] : ['decoration'], enabledExtensions: enabled ? ['decoration'] : [] }),
  })
  using _shared = SharedProcess.registerMockRpc({
    'ExtensionManagement.getAllExtensions': () => [{ activation: ['onEditorTextDecoration'], disabled: true, id: 'decoration', isolated: true }],
  })
  expect(await getTextDecorationExtensions()).toStrictEqual([expect.objectContaining({ disabled: true, id: 'decoration' })])
  enabled = true
  expect(await getTextDecorationExtensions()).toStrictEqual([expect.objectContaining({ disabled: false, id: 'decoration' })])
  expect(files.invocations.filter(([method]) => method === 'FileSystem.readFile')).toHaveLength(2)
})

test('a newly registered matching manifest is visible after an empty lookup', async () => {
  using _renderer = RendererWorker.registerMockRpc({
    'WebView.compatSharedProcessInvoke': () => '/config/disabled.json',
    'Workspace.getPath': () => '',
  })
  using _files = FileSystemWorker.registerMockRpc({ 'FileSystem.exists': () => false })
  using _shared = SharedProcess.registerMockRpc({ 'ExtensionManagement.getAllExtensions': () => [] })
  expect(await getTextDecorationExtensions()).toStrictEqual([])
  const manifest = { activation: ['onEditorTextDecoration'], id: 'dynamic', isolated: true }
  ExtensionsState.addExtension(manifest)
  expect(await getTextDecorationExtensions()).toStrictEqual([manifest])
})

test('application manifest overrides are resolved before filtering activation events', async () => {
  const applicationId = 'event-filter-application'
  ExtensionsState.createApplication(applicationId, PlatformType.Electron, [{ activation: ['other'], id: 'same-id', isolated: true }])
  using _shared = SharedProcess.registerMockRpc({
    'ExtensionManagement.getAllExtensions': () => [{ activation: ['onEditorTextDecoration'], id: 'same-id', isolated: true }],
  })
  try {
    expect(
      await getAllExtensionsWithState(ExtensionsState.get(applicationId), '/assets', PlatformType.Electron, undefined, isTextDecorationManifest),
    ).toStrictEqual([])
  } finally {
    ExtensionsState.removeApplication(applicationId)
  }
})

test('matching providers resolve the disabled extensions file location once per renderer connection', async () => {
  using renderer = RendererWorker.registerMockRpc({
    'WebView.compatSharedProcessInvoke': () => '/config/disabled.json',
    'Workspace.getPath': () => '',
  })
  using files = FileSystemWorker.registerMockRpc({
    'FileSystem.exists': () => true,
    'FileSystem.readFile': () => JSON.stringify({ disabledExtensions: [] }),
  })
  using _shared = SharedProcess.registerMockRpc({
    'ExtensionManagement.getAllExtensions': () => [{ activation: ['onEditorTextDecoration'], id: 'decoration', isolated: true }],
  })
  for (let index = 0; index < 3; index++) {
    expect(await getTextDecorationExtensions()).toStrictEqual([expect.objectContaining({ id: 'decoration' })])
  }
  expect(renderer.invocations.filter(([method]) => method === 'WebView.compatSharedProcessInvoke')).toStrictEqual([
    ['WebView.compatSharedProcessInvoke', 'PlatformPaths.getDisabledExtensionsJsonUri'],
  ])
  expect(files.invocations.filter(([method]) => method === 'FileSystem.readFile')).toHaveLength(3)
})

test('a failed disabled extensions file location lookup is retried', async () => {
  let fail = true
  using renderer = RendererWorker.registerMockRpc({
    'WebView.compatSharedProcessInvoke': () => {
      if (fail) {
        throw new Error('shared process unavailable')
      }
      return '/config/disabled.json'
    },
    'Workspace.getPath': () => '',
  })
  using _files = FileSystemWorker.registerMockRpc({
    'FileSystem.exists': () => true,
    'FileSystem.readFile': () => JSON.stringify({ disabledExtensions: ['decoration'] }),
  })
  using _shared = SharedProcess.registerMockRpc({
    'ExtensionManagement.getAllExtensions': () => [{ activation: ['onEditorTextDecoration'], id: 'decoration', isolated: true }],
  })
  expect(await getTextDecorationExtensions()).toStrictEqual([expect.not.objectContaining({ disabled: true })])
  fail = false
  expect(await getTextDecorationExtensions()).toStrictEqual([expect.objectContaining({ disabled: true, id: 'decoration' })])
  expect(renderer.invocations.filter(([method]) => method === 'WebView.compatSharedProcessInvoke')).toHaveLength(2)
})
