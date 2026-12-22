import { afterEach, beforeEach, expect, test } from '@jest/globals'
import { PlatformType } from '@lvce-editor/constants'
import { FileSystemWorker, RendererWorker, SharedProcess } from '@lvce-editor/rpc-registry'
import { executeLanguageProvider } from '../src/parts/ExecuteLanguageProvider/ExecuteLanguageProvider.ts'
import * as ExtensionsState from '../src/parts/ExtensionsState/ExtensionsState.ts'
import * as IsolatedExtensionHostWorkerState from '../src/parts/IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'

const textDocument = { languageId: 'plaintext', text: 'lorem ', uri: '/test.txt' }

beforeEach(() => {
  ExtensionsState.reset()
  ExtensionsState.update({ platform: PlatformType.Electron })
})

afterEach(() => {
  IsolatedExtensionHostWorkerState.clear()
  ExtensionsState.reset()
})

test('language features without a contributing extension do not read global or workspace enablement', async () => {
  using renderer = RendererWorker.registerMockRpc({
    'Layout.getAssetDir': () => '/assets',
    'WebView.compatSharedProcessInvoke': () => '/config/disabled.json',
    'Workspace.getPath': () => '/workspace',
  })
  using files = FileSystemWorker.registerMockRpc({
    'FileSystem.exists': () => false,
  })
  using _shared = SharedProcess.registerMockRpc({
    'ExtensionManagement.getAllExtensions': () => [{ activation: ['onLanguage:typescript'], id: 'typescript', isolated: true }],
  })

  for (const [kind, method] of [
    ['document highlight', 'provideDocumentHighlights'],
    ['linked editing range', 'provideLinkedEditingRanges'],
    ['document link', 'provideDocumentLinks'],
  ]) {
    await expect(executeLanguageProvider(ExtensionsState.get(), kind, method, textDocument, 0)).resolves.toStrictEqual({ found: false })
  }
  expect(files.invocations).toStrictEqual([])
  expect(renderer.invocations.filter(([method]) => method !== 'Layout.getAssetDir')).toStrictEqual([])
})

test('a contributing extension disabled in the global enablement file is not executed', async () => {
  using _renderer = RendererWorker.registerMockRpc({
    'Layout.getAssetDir': () => '/assets',
    'WebView.compatSharedProcessInvoke': () => '/config/disabled.json',
    'Workspace.getPath': () => '',
  })
  using files = FileSystemWorker.registerMockRpc({
    'FileSystem.exists': () => true,
    'FileSystem.readFile': () => JSON.stringify({ disabledExtensions: ['links'] }),
  })
  using _shared = SharedProcess.registerMockRpc({
    'ExtensionManagement.getAllExtensions': () => [{ activation: ['onLanguage:plaintext'], id: 'links', isolated: true }],
  })

  await expect(executeLanguageProvider(ExtensionsState.get(), 'document link', 'provideDocumentLinks', textDocument)).resolves.toStrictEqual({
    found: false,
  })
  expect(files.invocations.filter(([method]) => method === 'FileSystem.readFile')).toHaveLength(1)
})
