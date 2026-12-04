import { expect, test } from '@jest/globals'
import { RendererWorker } from '@lvce-editor/rpc-registry'
import { getLanguageServerRootUri } from '../src/parts/GetLanguageServerRootUri/GetLanguageServerRootUri.ts'

test('getLanguageServerRootUri returns the file URI for a Windows workspace', async () => {
  const rendererWorker = RendererWorker.registerMockRpc({
    'Workspace.getPath'() {
      return 'C:/Projects/Example'
    },
    'Workspace.getUri'() {
      return 'file:///C:/Projects/Example'
    },
  })

  await expect(getLanguageServerRootUri()).resolves.toBe('file:///C:/Projects/Example')

  rendererWorker[Symbol.dispose]()
})

test('getLanguageServerRootUri supports renderers that only expose the workspace path', async () => {
  const rendererWorker = RendererWorker.registerMockRpc({
    'Workspace.getPath'() {
      return 'file:///workspace'
    },
  })

  await expect(getLanguageServerRootUri()).resolves.toBe('file:///workspace')

  rendererWorker[Symbol.dispose]()
})

test('getLanguageServerRootUri tolerates an unavailable workspace', async () => {
  await expect(getLanguageServerRootUri()).resolves.toBeUndefined()
})
