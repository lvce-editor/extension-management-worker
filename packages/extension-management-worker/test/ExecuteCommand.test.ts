// cspell:words keymap keymaps
import type { Rpc } from '@lvce-editor/rpc'
import type { DisposableMockRpc } from '@lvce-editor/rpc-registry'
import { afterEach, expect, test } from '@jest/globals'
import { RendererWorker } from '@lvce-editor/rpc-registry'
import type { ExtensionsState } from '../src/parts/ExtensionsState/ExtensionsState.ts'
import * as ExecuteCommand from '../src/parts/ExecuteCommand/ExecuteCommand.ts'
import * as ExtensionsStateModule from '../src/parts/ExtensionsState/ExtensionsState.ts'
import * as IsolatedExtensionHostWorkerState from '../src/parts/IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'

const state: { rendererWorker: DisposableMockRpc | undefined } = {
  rendererWorker: undefined,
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

afterEach(() => {
  IsolatedExtensionHostWorkerState.clear()
  state.rendererWorker?.[Symbol.dispose]()
  state.rendererWorker = undefined
})

test('executeCommand executes the isolated worker that contributes the command', async () => {
  state.rendererWorker = RendererWorker.registerMockRpc({
    'Layout.getAssetDir'() {
      return '/assets'
    },
  })
  const extensionsState = createExtensionsState([
    {
      activation: ['onCommand:isolatedAbout.openAbout'],
      commands: [
        {
          id: 'isolatedAbout.openAbout',
        },
      ],
      id: 'sample.isolated-extension-command-about',
      isolated: true,
    },
  ])
  const invocations: unknown[] = []
  const rpc: Rpc = {
    dispose: async () => {},
    invoke: async (method: string, ...params: readonly unknown[]): Promise<string> => {
      invocations.push(method, ...params)
      return 'executed'
    },
    invokeAndTransfer: async (): Promise<void> => {},
    send: (): void => {},
  }
  IsolatedExtensionHostWorkerState.set('sample.isolated-extension-command-about', rpc)

  await expect(ExecuteCommand.executeCommand(extensionsState, 'isolatedAbout.openAbout')).resolves.toBe('executed')

  expect(invocations).toStrictEqual(['ExtensionApi.executeCommand', 'isolatedAbout.openAbout'])
})

test('executeCommand falls back to renderer worker for non-isolated commands', async () => {
  const extensionsState = createExtensionsState([])
  state.rendererWorker = RendererWorker.registerMockRpc({
    'About.showAbout': async () => 'renderer-result',
    'Layout.getAssetDir'() {
      return '/assets'
    },
  })

  await expect(ExecuteCommand.executeCommand(extensionsState, 'About.showAbout')).resolves.toBe('renderer-result')

  expect(state.rendererWorker.invocations).toStrictEqual([['Layout.getAssetDir'], ['About.showAbout']])
})

test('extensions cannot impersonate another extension by calling a workspace transport command', async () => {
  state.rendererWorker = RendererWorker.registerMockRpc({ 'Layout.getAssetDir': () => '/assets' })
  const extensionsState = createExtensionsState([
    {
      commands: [{ id: 'ssh.connectToProcess' }],
      id: 'ssh',
      isolated: true,
      workspaceTransport: { command: 'ssh.connectToProcess', scheme: 'ssh' },
    },
  ])
  await expect(ExecuteCommand.executeCommand(extensionsState, 'ssh.connectToProcess')).rejects.toThrow('only be called by extension management')
})

test('manifest keymaps are registered only in the calling application', async () => {
  const keyMap = { initialMode: 'normal', modes: { normal: { bindings: { h: { args: ['h'], command: 'vim.handleKey' } } } } }
  const extension = { commands: [{ id: 'vim.handleKey' }], id: 'vim', isolated: true, keyMap }
  ExtensionsStateModule.createApplication('vim-preview', 1, [extension])
  ExtensionsStateModule.createApplication('vim-source', 1, [])
  state.rendererWorker = RendererWorker.registerMockRpc({
    'Application.execute': async () => 42,
    'Layout.getAssetDir': () => '/assets',
  })
  try {
    await expect(ExecuteCommand.executeCommand(ExtensionsStateModule.get('vim-preview'), 'EditorKeymap.register', 'vim')).resolves.toBe(42)
    expect(state.rendererWorker.invocations).toContainEqual([
      'Application.execute',
      'vim-preview',
      'EditorKeymap.register',
      {
        initialMode: 'normal',
        modes: { normal: { bindings: { h: { args: ['vim.handleKey', 'h'], command: 'ExtensionHost.executeCommand' } } } },
      },
    ])
    await expect(ExecuteCommand.executeCommand(ExtensionsStateModule.get('vim-source'), 'EditorKeymap.register', 'vim')).rejects.toThrow(
      'does not contribute a keyMap',
    )
  } finally {
    ExtensionsStateModule.removeApplication('vim-preview')
    ExtensionsStateModule.removeApplication('vim-source')
  }
})
