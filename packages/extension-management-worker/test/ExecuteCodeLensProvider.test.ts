import type { Rpc } from '@lvce-editor/rpc'
import type { DisposableMockRpc } from '@lvce-editor/rpc-registry'
import { afterEach, beforeEach, expect, test } from '@jest/globals'
import { RendererWorker } from '@lvce-editor/rpc-registry'
import type { ExtensionsState } from '../src/parts/ExtensionsState/ExtensionsState.ts'
import { executeCodeLensProviders, resolveCodeLens } from '../src/parts/ExecuteCodeLensProvider/ExecuteCodeLensProvider.ts'
import * as IsolatedExtensionHostWorkerState from '../src/parts/IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'

const state: {
  rendererWorker: DisposableMockRpc | undefined
} = {
  rendererWorker: undefined,
}

const createRpc = (
  result: unknown,
): {
  readonly invocations: readonly unknown[]
  readonly rpc: Rpc
} => {
  const invocations: unknown[] = []
  const rpc: Rpc = {
    dispose: async () => {},
    invoke: async (method: string, ...params: readonly unknown[]): Promise<unknown> => {
      invocations.push([method, ...params])
      return result
    },
    invokeAndTransfer: async (): Promise<void> => {},
    send: (): void => {},
  }
  return {
    invocations,
    rpc,
  }
}

const createExtensionsState = (webExtensions: ExtensionsState['webExtensions']): ExtensionsState => {
  return {
    activatedExtensions: Object.create(null),
    cachedActivationEvents: Object.create(null),
    cachedExtensions: undefined,
    disabledIds: [],
    platform: 1,
    runtimeStatuses: Object.create(null),
    webExtensions,
  }
}

beforeEach(() => {
  state.rendererWorker = RendererWorker.registerMockRpc({
    'Layout.getAssetDir'() {
      return '/assets'
    },
  })
})

afterEach(() => {
  IsolatedExtensionHostWorkerState.clear()
  state.rendererWorker?.[Symbol.dispose]()
  state.rendererWorker = undefined
})

test('collects scoped lenses and resolves the action with the extension that owns it', async () => {
  const languageId = 'json'
  const document = { languageId, text: '{}', uri: 'file:///package.json' }
  const codeLensProviders = [{ fileNames: ['package.json'], id: 'lens', languageId, provideCommand: 'provide', resolveCommand: 'resolve' }]
  const extensions = createExtensionsState([
    { codeLensProviders, id: 'one', isolated: true },
    { codeLensProviders, id: 'two', isolated: true },
    { codeLensProviders, disabled: true, id: 'disabled', isolated: true },
  ])
  const lenses = [{ action: 'v2', label: 'Update', rowIndex: 0 }]
  const first = createRpc(lenses)
  const second = createRpc(lenses)
  const disabled = createRpc(lenses)
  IsolatedExtensionHostWorkerState.set('one', first.rpc)
  IsolatedExtensionHostWorkerState.set('two', second.rpc)
  IsolatedExtensionHostWorkerState.set('disabled', disabled.rpc)

  await expect(executeCodeLensProviders(extensions, { ...document, uri: 'file:///settings.json' })).resolves.toStrictEqual([])
  await expect(executeCodeLensProviders(extensions, document)).resolves.toStrictEqual([
    { extensionId: 'one', lenses, providerId: 'lens' },
    { extensionId: 'two', lenses, providerId: 'lens' },
  ])
  expect(disabled.invocations).toStrictEqual([])
  await expect(resolveCodeLens(extensions, document, 'disabled', 'lens', 'v2')).resolves.toBeUndefined()
  await expect(resolveCodeLens(extensions, document, 'two', 'unknown', 'v2')).resolves.toBeUndefined()
  await resolveCodeLens(extensions, document, 'two', 'lens', 'v2')
  expect(first.invocations).toStrictEqual([['ExtensionApi.executeCommand', 'provide', document]])
  expect(second.invocations).toStrictEqual([
    ['ExtensionApi.executeCommand', 'provide', document],
    ['ExtensionApi.executeCommand', 'resolve', document, 'v2'],
  ])
})
