import type { Rpc } from '@lvce-editor/rpc'
import { afterEach, beforeEach, expect, jest, test } from '@jest/globals'
import { RendererWorker, SharedProcess } from '@lvce-editor/rpc-registry'
import { addExtension } from '../src/parts/AddExtension/AddExtension.ts'
import * as DeclaredRpcState from '../src/parts/DeclaredRpcState/DeclaredRpcState.ts'
import * as ExtensionHostRpcState from '../src/parts/ExtensionHostRpcState/ExtensionHostRpcState.ts'
import * as ExtensionsState from '../src/parts/ExtensionsState/ExtensionsState.ts'
import { getRpc } from '../src/parts/GetIsolatedExtensionHostWorkerRpc/GetIsolatedExtensionHostWorkerRpc.ts'
import { getOrCreateIsolatedExtensionHostWorker } from '../src/parts/GetOrCreateIsolatedExtensionHostWorker/GetOrCreateIsolatedExtensionHostWorker.ts'
import * as IsolatedExtensionHostWorkerState from '../src/parts/IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'
import * as RemovedWebExtensions from '../src/parts/RemovedWebExtensions/RemovedWebExtensions.ts'
import { removeWebExtension } from '../src/parts/RemoveWebExtension/RemoveWebExtension.ts'

const uri = 'https://example.com/fixtures/sample.one'
const otherUri = 'https://example.com/fixtures/sample.two'

const createRpc = (): Rpc => {
  return {
    dispose: jest.fn(async () => {}),
    invoke: async () => undefined,
    invokeAndTransfer: async () => undefined,
    send: () => {},
  }
}

const failToDispose = async (): Promise<void> => {
  throw new Error('failed')
}

const createMocks = () => {
  const rendererWorker = RendererWorker.registerMockRpc({
    'ExtensionManagement.handleExtensionsCacheInvalidated'() {},
    'LaunchIsolatedExtensionHostWorker.disposeIsolatedExtensionHostWorker'() {},
    'Layout.getStatusBarVisible'() {
      return false
    },
  })
  const sharedProcess = SharedProcess.registerMockRpc({
    'LanguageServer.dispose'() {},
  })
  return {
    rendererWorker,
    sharedProcess,
    [Symbol.dispose](): void {
      rendererWorker[Symbol.dispose]()
      sharedProcess[Symbol.dispose]()
    },
  }
}

beforeEach(() => {
  ExtensionsState.reset()
  RemovedWebExtensions.reset()
})

afterEach(() => {
  DeclaredRpcState.clear()
  IsolatedExtensionHostWorkerState.clear()
  jest.restoreAllMocks()
})

test('removes only the extension with the uri when no extension has an id', async () => {
  using mocks = createMocks()
  const rpc = createRpc()
  ExtensionsState.setWebExtensions([{ uri }, { uri: otherUri }, { uri }])
  ExtensionsState.updateRuntimeStatus('sample.one', {})
  IsolatedExtensionHostWorkerState.set('sample.one', rpc)

  expect(await removeWebExtension(uri)).toBe(true)

  expect(ExtensionsState.get().webExtensions).toStrictEqual([{ uri: otherUri }])
  expect(ExtensionsState.getRuntimeStatus('sample.one')).toBeUndefined()
  expect(IsolatedExtensionHostWorkerState.get('sample.one')).toBeUndefined()
  expect(rpc.dispose).toHaveBeenCalledTimes(1)
  expect(mocks.rendererWorker.invocations).toStrictEqual([
    ['LaunchIsolatedExtensionHostWorker.disposeIsolatedExtensionHostWorker', 'sample.one'],
    ['ExtensionManagement.handleExtensionsCacheInvalidated'],
  ])
})

test('does nothing for an unknown uri and never uninstalls in the shared process', async () => {
  using mocks = createMocks()
  ExtensionsState.setWebExtensions([{ uri }])

  expect(await removeWebExtension(uri)).toBe(true)
  const { length } = mocks.rendererWorker.invocations
  expect(await removeWebExtension(uri)).toBe(false)

  expect(mocks.rendererWorker.invocations).toHaveLength(length)
  expect(mocks.sharedProcess.invocations).toStrictEqual([['LanguageServer.dispose', 'sample.one']])
})

test('removes declared rpcs and refreshes the status bar', async () => {
  using mocks = createMocks()
  const rpc = { id: 'sample.rpc', type: 'web-worker', url: 'worker.js' }
  ExtensionsState.setWebExtensions([{ id: 'sample.id', rpc: [rpc], statusBarItems: [{ text: 'Ready' }], uri }])
  DeclaredRpcState.set({ id: 'sample.id', rpc: [rpc], uri })
  ExtensionHostRpcState.add(rpc.id, rpc)

  await removeWebExtension(uri)

  expect(DeclaredRpcState.get('sample.id')).toBeUndefined()
  expect(ExtensionHostRpcState.get(rpc.id)).toBeUndefined()
  expect(mocks.rendererWorker.invocations).toStrictEqual([['ExtensionManagement.handleExtensionsCacheInvalidated'], ['Layout.getStatusBarVisible']])
})

test('cancels a launch that is still in progress', async () => {
  using _mocks = createMocks()
  const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
  const rpc = createRpc()
  const { promise, resolve } = Promise.withResolvers<Rpc>()
  ExtensionsState.setWebExtensions([{ uri }])
  const launch = getOrCreateIsolatedExtensionHostWorker('sample.one', '/main.js', '', '', () => promise)

  await Promise.all([expect(launch).rejects.toThrow('Extension was removed while starting: sample.one'), removeWebExtension(uri)])
  resolve(rpc)
  await promise
  await Promise.resolve()

  expect(rpc.dispose).toHaveBeenCalledTimes(1)
  expect(IsolatedExtensionHostWorkerState.get('sample.one')).toBeUndefined()
  expect(errorSpy).not.toHaveBeenCalled()
})

test('a request with an outdated manifest does not start the extension again', async () => {
  using _mocks = createMocks()
  const extension = { browser: 'main.js', uri }
  const getOrCreate = jest.fn(async () => createRpc())
  ExtensionsState.setWebExtensions([extension])
  await removeWebExtension(uri)

  await expect(getRpc(extension, '', 0, '', getOrCreate)).rejects.toThrow(`Extension was removed: ${uri}`)
  expect(getOrCreate).not.toHaveBeenCalled()

  await addExtension(extension)
  expect(ExtensionsState.get().webExtensions).toStrictEqual([extension])
  expect(() => RemovedWebExtensions.assertNotRemoved(uri)).not.toThrow()
})

test('cleans up the state when disposing the runtime fails', async () => {
  using mocks = createMocks()
  ExtensionsState.setWebExtensions([{ uri }])
  ExtensionsState.updateRuntimeStatus('sample.one', {})
  IsolatedExtensionHostWorkerState.set('sample.one', { ...createRpc(), dispose: failToDispose })

  await removeWebExtension(uri)

  expect(IsolatedExtensionHostWorkerState.get('sample.one')).toBeUndefined()
  expect(ExtensionsState.get().webExtensions).toStrictEqual([])
  expect(ExtensionsState.getRuntimeStatus('sample.one')).toBeUndefined()
  expect(mocks.rendererWorker.invocations.at(-1)).toStrictEqual(['ExtensionManagement.handleExtensionsCacheInvalidated'])
})
