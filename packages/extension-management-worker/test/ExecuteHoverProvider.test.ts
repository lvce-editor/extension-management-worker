import type { Rpc } from '@lvce-editor/rpc'
import type { DisposableMockRpc } from '@lvce-editor/rpc-registry'
import { afterEach, beforeEach, expect, test } from '@jest/globals'
import { RendererWorker } from '@lvce-editor/rpc-registry'
import type { ExtensionsState } from '../src/parts/ExtensionsState/ExtensionsState.ts'
import * as ExecuteHoverProvider from '../src/parts/ExecuteHoverProvider/ExecuteHoverProvider.ts'
import * as IsolatedExtensionHostWorkerState from '../src/parts/IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'

const state: {
  rendererWorker: DisposableMockRpc | undefined
} = {
  rendererWorker: undefined,
}

const createRpc = (
  result: unknown,
  error?: Error,
): {
  readonly invocations: readonly unknown[]
  readonly rpc: Rpc
} => {
  const invocations: unknown[] = []
  const rpc: Rpc = {
    dispose: async () => {},
    invoke: async (method: string, ...params: readonly unknown[]): Promise<unknown> => {
      invocations.push([method, ...params])
      if (error) {
        throw error
      }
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

test('executeHoverProvider asks matching isolated hover providers and returns the first result', async () => {
  const textDocument = {
    languageId: 'javascript',
    text: 'const value=1',
    uri: 'file:///test.js',
  }
  const extensionsState = createExtensionsState([
    {
      hoverProviders: [
        {
          id: 'hover.javascript.one',
          languageId: 'javascript',
        },
      ],
      id: 'extension-one',
      isolated: true,
    },
    {
      hoverProviders: [
        {
          id: 'hover.javascript.two',
          languageId: 'javascript',
        },
      ],
      id: 'extension-two',
      isolated: true,
    },
    {
      hoverProviders: [
        {
          id: 'hover.css',
          languageId: 'css',
        },
      ],
      id: 'extension-css',
      isolated: true,
    },
  ])
  const firstResult = {
    documentation: 'first',
  }
  const secondResult = {
    documentation: 'second',
  }
  const firstRpc = createRpc(firstResult)
  const secondRpc = createRpc(secondResult)
  IsolatedExtensionHostWorkerState.set('extension-one', firstRpc.rpc)
  IsolatedExtensionHostWorkerState.set('extension-two', secondRpc.rpc)

  await expect(ExecuteHoverProvider.executeHoverProvider(extensionsState, textDocument, 4)).resolves.toStrictEqual(firstResult)

  expect(firstRpc.invocations).toStrictEqual([['ExtensionApi.executeHoverProvider', textDocument, 4]])
  expect(secondRpc.invocations).toStrictEqual([['ExtensionApi.executeHoverProvider', textDocument, 4]])
})

test('executeHoverProvider returns undefined when no matching isolated hover provider exists', async () => {
  const extensionsState = createExtensionsState([
    {
      hoverProviders: [
        {
          id: 'hover.css',
          languageId: 'css',
        },
      ],
      id: 'extension-css',
      isolated: true,
    },
  ])

  await expect(
    ExecuteHoverProvider.executeHoverProvider(extensionsState, {
      languageId: 'javascript',
    }),
  ).resolves.toBeUndefined()
})

test('executeHoverProvider ignores disabled hover provider contributions', async () => {
  const textDocument = {
    languageId: 'javascript',
  }
  const extensionsState = createExtensionsState([
    {
      disabled: true,
      hoverProviders: [
        {
          id: 'hover.javascript',
          languageId: 'javascript',
        },
      ],
      id: 'extension-javascript',
      isolated: true,
    },
  ])
  const rpc = createRpc({
    documentation: 'ignored',
  })
  IsolatedExtensionHostWorkerState.set('extension-javascript', rpc.rpc)

  await expect(ExecuteHoverProvider.executeHoverProvider(extensionsState, textDocument)).resolves.toBeUndefined()

  expect(rpc.invocations).toStrictEqual([])
})

test('executeHoverProvider ignores non-isolated hover provider contributions', async () => {
  const extensionsState = createExtensionsState([
    {
      hoverProviders: [
        {
          id: 'hover.javascript',
          languageId: 'javascript',
        },
      ],
      id: 'extension-one',
      isolated: false,
    },
  ])
  const rpc = createRpc({
    documentation: 'ignored',
  })
  IsolatedExtensionHostWorkerState.set('extension-one', rpc.rpc)

  await expect(
    ExecuteHoverProvider.executeHoverProvider(extensionsState, {
      languageId: 'javascript',
    }),
  ).resolves.toBeUndefined()

  expect(rpc.invocations).toStrictEqual([])
})

test('executeHoverProvider propagates isolated hover provider errors', async () => {
  const textDocument = {
    languageId: 'javascript',
    text: 'const value=1',
    uri: 'file:///test.js',
  }
  const extensionsState = createExtensionsState([
    {
      hoverProviders: [
        {
          id: 'hover.javascript',
          languageId: 'javascript',
        },
      ],
      id: 'extension-one',
      isolated: true,
    },
  ])
  const rpc = createRpc(undefined, new Error('isolated hover failed'))
  IsolatedExtensionHostWorkerState.set('extension-one', rpc.rpc)

  await expect(ExecuteHoverProvider.executeHoverProvider(extensionsState, textDocument, 4)).rejects.toThrow('isolated hover failed')

  expect(rpc.invocations).toStrictEqual([['ExtensionApi.executeHoverProvider', textDocument, 4]])
})

test.each<{
  readonly expected: string
  readonly fallback: boolean
  readonly scoped: boolean
  readonly scopedResult: string | { readonly documentation: string } | undefined
  readonly uri: string
}>([
  { expected: 'npm version', fallback: false, scoped: true, scopedResult: { documentation: 'npm version' }, uri: 'file:///package.json' },
  { expected: 'schema', fallback: true, scoped: true, scopedResult: undefined, uri: 'file:///package.json' },
  { expected: 'schema', fallback: true, scoped: true, scopedResult: 'npm offline', uri: 'file:///package.json' },
  { expected: 'schema', fallback: true, scoped: false, scopedResult: { documentation: 'npm version' }, uri: 'file:///settings.json' },
])(
  'executes file-specific hover before the generic provider when applicable ($uri, $expected)',
  async ({ expected, fallback, scoped, scopedResult, uri }) => {
    const languageId = 'json'
    const generic = createRpc({ documentation: 'schema' })
    const fileSpecific = typeof scopedResult === 'string' ? createRpc(undefined, new Error(scopedResult)) : createRpc(scopedResult)
    const extensionsState = createExtensionsState([
      { hoverProviders: [{ id: 'schema', languageId }], id: 'generic', isolated: true },
      { hoverProviders: [{ fileNames: ['package.json'], id: 'npm', languageId }], id: 'file-specific', isolated: true },
    ])
    IsolatedExtensionHostWorkerState.set('generic', generic.rpc)
    IsolatedExtensionHostWorkerState.set('file-specific', fileSpecific.rpc)
    const document = { languageId, uri }
    await expect(ExecuteHoverProvider.executeHoverProvider(extensionsState, document, 10)).resolves.toStrictEqual({ documentation: expected })
    expect(fileSpecific.invocations).toHaveLength(Number(scoped))
    expect(generic.invocations).toHaveLength(Number(fallback))
  },
)
