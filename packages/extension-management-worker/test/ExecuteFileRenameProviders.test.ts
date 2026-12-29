import type { Rpc } from '@lvce-editor/rpc'
import type { DisposableMockRpc } from '@lvce-editor/rpc-registry'
import { afterEach, beforeEach, expect, jest, test } from '@jest/globals'
import { RendererWorker } from '@lvce-editor/rpc-registry'
import type { ExtensionsState } from '../src/parts/ExtensionsState/ExtensionsState.ts'
import { executeFileRenameProviders } from '../src/parts/ExecuteFileRenameProviders/ExecuteFileRenameProviders.ts'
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

const typeScriptExtension = {
  fileRenameProviders: [{ extensions: ['.ts', '.tsx'], id: 'typescript.fileRename' }],
  id: 'typescript',
  isolated: true,
}

const files = [{ isFolder: false, newUri: 'file:///test/b.ts', oldUri: 'file:///test/a.ts' }]
const textDocuments = [{ text: "import './a.ts'", uri: 'file:///test/main.ts' }]
const edits = [{ edits: [{ deleted: 6, inserted: './b.ts', offset: 8 }], uri: 'file:///test/main.ts' }]

test('returns the edits of a provider that handles the file extension', async () => {
  const { invocations, rpc } = createRpc(edits)
  IsolatedExtensionHostWorkerState.set('typescript', rpc)

  await expect(executeFileRenameProviders(createExtensionsState([typeScriptExtension]), files, textDocuments)).resolves.toStrictEqual(edits)
  expect(invocations).toStrictEqual([['ExtensionApi.executeFileRenameProvider', 'typescript.fileRename', files, textDocuments]])
})

test('does not activate providers for other file extensions', async () => {
  const { invocations, rpc } = createRpc(edits)
  IsolatedExtensionHostWorkerState.set('typescript', rpc)
  const otherFiles = [{ isFolder: false, newUri: 'file:///test/b.md', oldUri: 'file:///test/a.md' }]

  await expect(executeFileRenameProviders(createExtensionsState([typeScriptExtension]), otherFiles, [])).resolves.toStrictEqual([])
  expect(invocations).toStrictEqual([])
})

test('asks every provider about folders', async () => {
  const { invocations, rpc } = createRpc([])
  IsolatedExtensionHostWorkerState.set('typescript', rpc)
  const folders = [{ isFolder: true, newUri: 'file:///test/new', oldUri: 'file:///test/old' }]

  await expect(executeFileRenameProviders(createExtensionsState([typeScriptExtension]), folders, [])).resolves.toStrictEqual([])
  expect(invocations).toHaveLength(1)
})

test('keeps the edits of other providers when one fails', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const failing = createRpc(undefined, new Error('oops'))
  const working = createRpc(edits)
  IsolatedExtensionHostWorkerState.set('failing', failing.rpc)
  IsolatedExtensionHostWorkerState.set('typescript', working.rpc)
  const extensionsState = createExtensionsState([{ ...typeScriptExtension, id: 'failing' }, typeScriptExtension])

  await expect(executeFileRenameProviders(extensionsState, files, textDocuments)).resolves.toStrictEqual(edits)
  expect(failing.invocations).toHaveLength(1)
  expect(warn).toHaveBeenCalledWith('Failed to execute file rename provider of extension failing: Error: oops')
  warn.mockRestore()
})

test.each([
  ['disabled', { ...typeScriptExtension, disabled: true }],
  ['not isolated', { ...typeScriptExtension, isolated: false }],
  ['without file rename providers', { id: 'typescript', isolated: true }],
])('ignores extensions that are %s', async (_name: string, extension: Readonly<ExtensionsState['webExtensions'][number]>) => {
  const { invocations, rpc } = createRpc(edits)
  IsolatedExtensionHostWorkerState.set('typescript', rpc)

  await expect(executeFileRenameProviders(createExtensionsState([extension]), files, textDocuments)).resolves.toStrictEqual([])
  expect(invocations).toStrictEqual([])
})
