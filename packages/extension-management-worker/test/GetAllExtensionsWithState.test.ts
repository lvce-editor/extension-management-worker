import type { DisposableMockRpc } from '@lvce-editor/rpc-registry'
import { afterEach, beforeEach, expect, jest, test } from '@jest/globals'
import { PlatformType } from '@lvce-editor/constants'
import { RendererWorker, SharedProcess } from '@lvce-editor/rpc-registry'
import * as ExtensionsState from '../src/parts/ExtensionsState/ExtensionsState.ts'
import { getAllExtensionsWithState } from '../src/parts/GetAllExtensionsWithState/GetAllExtensionsWithState.ts'
import { getViewsFromExtensions } from '../src/parts/GetViewsFromExtensions/GetViewsFromExtensions.ts'

const state: {
  rendererWorker: DisposableMockRpc | undefined
  sharedProcess: DisposableMockRpc | undefined
} = {
  rendererWorker: undefined,
  sharedProcess: undefined,
}

const chatExtension = (path: string) => ({
  browser: 'dist/chatMain.js',
  builtin: true,
  id: 'builtin.chat-view-2',
  isolated: true,
  path,
  uri: path,
  views: [
    {
      icon: 'media/chat.svg',
      id: 'chat2.views.chat',
      kind: 'virtualDom',
      title: 'Chat 2',
    },
  ],
})

beforeEach(() => {
  jest.restoreAllMocks()
  ExtensionsState.reset()
  state.rendererWorker = RendererWorker.registerMockRpc({
    'Layout.getAssetDir'() {
      return '/static'
    },
    'Layout.getPlatform'() {
      return PlatformType.Test
    },
    'Workspace.getPath'() {
      return ''
    },
    'Workspace.getUri'() {
      return 'file:///workspace'
    },
  })
})

afterEach(() => {
  state.rendererWorker?.[Symbol.dispose]()
  state.rendererWorker = undefined
  state.sharedProcess?.[Symbol.dispose]()
  state.sharedProcess = undefined
})

test('getAllExtensionsWithState - same extension id from shared process and web extension list is listed once', async () => {
  // Shared process discovers the builtin Chat 2 extension from its install location.
  state.sharedProcess = SharedProcess.registerMockRpc({
    'ExtensionManagement.getAllExtensions'() {
      return [chatExtension('file:///static/extensions/builtin.chat-view-2')]
    },
    'ExtensionManagement.getExtensionEtags'() {
      return {}
    },
  })
  // The same extension is also added as a web extension from a second path.
  ExtensionsState.setWebExtensions([chatExtension('file:///static/extensions/builtin.chat-view-2/')])

  const extensions = await getAllExtensionsWithState(ExtensionsState.get(), '/static', PlatformType.Test)
  const ids = extensions.map((extension) => extension.id)
  const views = getViewsFromExtensions(extensions, '/static', PlatformType.Test)

  expect(ids).toStrictEqual(['builtin.chat-view-2'])
  expect(views.map((view) => view.id)).toStrictEqual(['chat2.views.chat'])
})
