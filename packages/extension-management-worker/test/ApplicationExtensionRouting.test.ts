import type { Rpc } from '@lvce-editor/rpc'
import type { DisposableMockRpc } from '@lvce-editor/rpc-registry'
import { afterEach, beforeEach, expect, jest, test } from '@jest/globals'
import { RendererWorker } from '@lvce-editor/rpc-registry'
import * as ActivateByEvent from '../src/parts/ActivateByEvent/ActivateByEvent.ts'
import { commandMap } from '../src/parts/CommandMap/CommandMap.ts'
import { disposeExtensionApplication } from '../src/parts/DisposeExtensionApplication/DisposeExtensionApplication.ts'
import * as ExtensionsState from '../src/parts/ExtensionsState/ExtensionsState.ts'
import * as ExtensionViewInstanceState from '../src/parts/ExtensionViewInstanceState/ExtensionViewInstanceState.ts'
import * as FileChangeHandlerRegistry from '../src/parts/FileChangeHandlerRegistry/FileChangeHandlerRegistry.ts'
import { handleRpcInfos } from '../src/parts/HandleRpcInfos/HandleRpcInfos.ts'
import * as Rpcs from '../src/parts/IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'

const state: { renderer: DisposableMockRpc | undefined } = { renderer: undefined }
const disposeWorker = jest.fn(async (_id: string) => {})
const execute = jest.fn(async (...args: readonly unknown[]) => args)
const rerender = jest.fn(async (...args: readonly unknown[]) => args)
const manifest = { fileSystemProviders: [{ id: 'memfs' }], id: 'sample', isolated: true }

beforeEach(() => {
  jest.useFakeTimers()
  disposeWorker.mockClear()
  execute.mockClear()
  rerender.mockClear()
  ExtensionsState.createApplication('source', 1, [manifest])
  ExtensionsState.createApplication('preview', 1, [manifest])
  state.renderer = RendererWorker.registerMockRpc({
    'Application.execute': execute,
    'Extensions.getPreference': () => 4,
    'LaunchIsolatedExtensionHostWorker.disposeIsolatedExtensionHostWorker': disposeWorker,
    'Layout.getAssetDir': () => '/assets',
    'Viewlet.executeViewletCommand': rerender,
  })
})

afterEach(() => {
  jest.clearAllTimers()
  jest.useRealTimers()
  for (const id of ['source', 'preview']) {
    try {
      ActivateByEvent.resetAllExtensionActivations(ExtensionsState.get(id))
    } catch {
      // Disposal tests already removed the application.
    }
    ExtensionsState.removeApplication(id)
    Rpcs.clear(id)
    FileChangeHandlerRegistry.reset(id)
  }
  ExtensionViewInstanceState.clear()
  state.renderer?.[Symbol.dispose]()
})

test('application metadata and status calls stay within the requested session', async () => {
  const invoke = commandMap['Extensions.invokeForApplication']
  const catalog = await invoke('source', 'Extensions.getAllExtensions', '/assets', 1)
  expect(catalog).toStrictEqual([expect.objectContaining({ ...manifest, applicationId: 'source' })])
  expect(await invoke('preview', 'Extensions.getAllExtensions')).toStrictEqual([expect.objectContaining({ applicationId: 'preview' })])
  expect(await invoke('source', 'Extensions.getViews', '/assets', 1)).toStrictEqual([])
  expect(await invoke('preview', 'Extensions.getViews')).toStrictEqual([])
  expect(await invoke('source', 'Extensions.getRuntimeStatus', 'sample')).toBeUndefined()
  expect(await invoke('source', 'Extensions.getStatusBarItems')).toStrictEqual([])
  expect(await invoke('source', 'Extensions.activateByEvent', 'onNothing', '/assets', 1)).toStrictEqual({
    error: undefined,
    hasActivatedExtensions: false,
  })
  expect(await invoke('preview', 'Extensions.activateByEvent', 'none', '/assets')).toStrictEqual({ error: undefined, hasActivatedExtensions: false })
  await invoke('source', 'Extensions.handleFileChanges', { changed: ['memfs:///main.ts'] })
  await expect(invoke('source', 'Unknown.command')).rejects.toThrow('does not support application context')
  await invoke('source', 'Extensions.executeCommand', 'Main.openInput', 'memfs:///main.ts')
  await invoke('preview', 'Extensions.executeCommand', 'FileSystem.getBlob', 'file:///workspace/heap.heapsnapshot')
  expect(execute.mock.calls).toStrictEqual([
    ['source', 'Main.openInput', 'memfs:///main.ts'],
    ['preview', 'FileSystem.getBlob', 'file:///workspace/heap.heapsnapshot'],
  ])
})

test('application manifests cannot mutate global declared RPC registries', () => {
  const application = ExtensionsState.get('preview')
  expect(() => handleRpcInfos({ ...application, path: '/preview', rpc: [{ id: 'shared', type: 'node' }] }, 1)).toThrow('only support web-worker')
  expect(() => handleRpcInfos({ applicationId: 'preview' }, 1)).not.toThrow()
})

const rpc = (value: string): Rpc => ({
  dispose: async () => {},
  invoke: async () => value,
  invokeAndTransfer: async () => {},
  send: () => {},
})

test('the same provider and URI route to distinct application workers', async () => {
  Rpcs.set('sample', rpc('source content'), 'source')
  Rpcs.set('sample', rpc('preview content'), 'preview')
  const invoke = commandMap['Extensions.invokeForApplication']
  expect(await invoke('source', 'Extensions.executeFileSystemProviderReadFile', 'memfs', 'memfs:///README.md')).toStrictEqual({
    found: true,
    result: 'source content',
  })
  expect(await invoke('preview', 'Extensions.executeFileSystemProviderReadFile', 'memfs', 'memfs:///README.md')).toStrictEqual({
    found: true,
    result: 'preview content',
  })
  expect(Rpcs.get('sample')).toBeUndefined()
})

test('unsupported application commands fail closed and filesystem callbacks carry their owner', async () => {
  const invoke = commandMap['Extensions.invokeForApplication']
  await expect(invoke('preview', 'Extensions.disposeAllRuntimes')).rejects.toThrow('does not support application context')
  await invoke('source', 'ExtensionApi.readFile', 'memfs:///main.ts')
  expect(execute).toHaveBeenCalledWith('source', 'FileSystem.readFile', 'memfs:///main.ts')
  expect(await invoke('source', 'Extensions.getDynamicWebExtensions')).toStrictEqual([manifest])
})

test('disposal invalidates the application before awaiting teardown and leaves its sibling running', async () => {
  const gate = Promise.withResolvers<void>()
  const preview = { ...rpc('preview'), dispose: () => gate.promise }
  const source = rpc('source')
  Rpcs.set('sample', preview, 'preview')
  Rpcs.set('sample', source, 'source')
  FileChangeHandlerRegistry.register('sample', 'preview')
  const application = ExtensionsState.get('preview')
  const disposing = disposeExtensionApplication('preview')
  expect(ExtensionsState.isCurrentApplication(application)).toBe(false)
  expect(Rpcs.get('sample', 'preview')).toBeUndefined()
  expect(Rpcs.get('sample', 'source')).toBe(source)
  expect(FileChangeHandlerRegistry.getRegisteredExtensionIds('preview')).toStrictEqual([])
  expect(disposeWorker).toHaveBeenCalledWith(JSON.stringify(['preview', application.applicationGeneration, 'sample']))
  gate.resolve()
  await disposing
})

test('disposal still terminates the physical worker if RPC disposal throws synchronously', async () => {
  Rpcs.set(
    'sample',
    {
      ...rpc('preview'),
      dispose: () => {
        throw new Error('broken transport')
      },
    },
    'preview',
  )
  await expect(disposeExtensionApplication('preview')).rejects.toThrow('Failed to dispose extension application')
  expect(disposeWorker).toHaveBeenCalledTimes(1)
  expect(ExtensionsState.get('source').webExtensions).toStrictEqual([manifest])
})

test.each(['ExtensionHostQuickPick.showQuickPick', 'ExtensionHostQuickPick.showQuickInput'])('%s keeps the calling application', async (method) => {
  const options = { items: [], placeholder: 'Choose a sample' }
  const invoke = commandMap['Extensions.invokeForApplication']
  await invoke('preview', method, options)
  await invoke('source', method, options)
  expect(execute.mock.calls).toStrictEqual([
    ['preview', method, options],
    ['source', method, options],
  ])
})

test('dialogs are routed only to the calling application', async () => {
  const options = { confirmMessage: 'OK', message: 'No files have been changed.', title: 'Example Error', type: 'error' }
  const invoke = commandMap['Extensions.invokeForApplication']
  await invoke('preview', 'ExtensionHostDialog.showDialog', options)
  await invoke('source', 'ExtensionHostDialog.showDialog', options)
  expect(execute.mock.calls).toStrictEqual([
    ['preview', 'Dialog.show', options],
    ['source', 'Dialog.show', options],
  ])
})

test('notification popups are routed only to the calling application', async () => {
  const invoke = commandMap['Extensions.invokeForApplication']
  await invoke('preview', 'Extensions.showNotification', 'info', 'Hello World!')
  await invoke('source', 'Extensions.showNotification', 'warning', 'Source warning')
  expect(execute.mock.calls).toStrictEqual([
    ['preview', 'Notification.create', 'info', 'Hello World!'],
    ['source', 'Notification.create', 'warning', 'Source warning'],
  ])
  await disposeExtensionApplication('preview')
  await expect(invoke('preview', 'Extensions.showNotification', 'info', 'Late message')).rejects.toThrow('Extension application not found: preview')
  expect(execute).toHaveBeenCalledTimes(2)
})

test('view rerender requests are routed to the calling application renderer', async () => {
  const invoke = commandMap['Extensions.invokeForApplication']
  ExtensionViewInstanceState.set(42, {
    applicationId: 'preview',
    rpc: rpc('preview'),
    status: 'ready',
    viewId: 'sample.view',
  })
  await invoke('preview', 'Extensions.requestViewRerender', 42)
  expect(rerender).toHaveBeenCalledWith(42, 'rerender')
  await expect(invoke('source', 'Extensions.requestViewRerender', 42)).rejects.toThrow('does not belong to application source')
  expect(rerender).toHaveBeenCalledTimes(1)
})

test('application extension queries return only requested fields without changing stored manifests', async () => {
  const invoke = commandMap['Extensions.invokeForApplication']
  expect(await invoke('source', 'Extensions.getAllExtensions', '/assets', 1, ['id', 'applicationId'])).toStrictEqual([
    { applicationId: 'source', id: 'sample' },
  ])
  expect(await invoke('preview', 'Extensions.getAllExtensions', '/assets', 1, [])).toStrictEqual([{}])
  expect(await invoke('source', 'Extensions.getAllExtensions', '/assets', 1, ['missing', 'toString'])).toStrictEqual([{}])
  expect(await invoke('source', 'Extensions.getDynamicWebExtensions')).toStrictEqual([manifest])
  expect(await invoke('source', 'Extensions.getAllExtensions', '/assets', 1)).toStrictEqual([
    expect.objectContaining({ ...manifest, applicationId: 'source' }),
  ])
})

test('preference calls use the calling application renderer rather than the global shell', async () => {
  const invoke = commandMap['Extensions.invokeForApplication']
  await invoke('preview', 'Extensions.getPreference', 'editor.fontSize')
  await invoke('source', 'Extensions.setPreference', 'editor.fontSize', 18)
  expect(execute.mock.calls).toStrictEqual([
    ['preview', 'Preferences.get', 'editor.fontSize'],
    ['source', 'Preferences.update', { 'editor.fontSize': 18 }],
  ])
})

const languageExtension = (path: string, id: string) => ({
  id: 'sample.language',
  isolated: true,
  languages: [{ extensions: [`.${id}`], id, tokenize: 'tokenize.js' }],
  path,
})

test('language contributions and tokenizer paths stay within their application', async () => {
  ExtensionsState.update({ webExtensions: [languageExtension('https://example.com/source', 'source')] }, 'source')
  ExtensionsState.update({ webExtensions: [languageExtension('https://example.com/preview', 'sprout')] }, 'preview')
  const invoke = commandMap['Extensions.invokeForApplication']
  expect(await invoke('source', 'Extensions.getLanguages', 1, '/assets')).toStrictEqual([
    { extensionPath: 'https://example.com/source', extensions: ['.source'], id: 'source', tokenize: 'https://example.com/source/tokenize.js' },
  ])
  expect(await invoke('preview', 'Extensions.getLanguages', 1, '/assets')).toStrictEqual([
    { extensionPath: 'https://example.com/preview', extensions: ['.sprout'], id: 'sprout', tokenize: 'https://example.com/preview/tokenize.js' },
  ])
  ExtensionsState.update({ webExtensions: [languageExtension('https://example.com/updated', 'sprout')] }, 'preview')
  expect(await invoke('preview', 'Extensions.getLanguages', 1, '/assets')).toStrictEqual([
    { extensionPath: 'https://example.com/updated', extensions: ['.sprout'], id: 'sprout', tokenize: 'https://example.com/updated/tokenize.js' },
  ])
})
