import { afterEach, expect, jest, test } from '@jest/globals'
import { CacheWorker } from '@lvce-editor/rpc-registry'
import * as CommandMapRef from '../src/parts/CommandMapRef/CommandMapRef.ts'
import { createExtensionCommandExecutor, createExtensionCommandMap } from '../src/parts/CreateExtensionCommandMap/CreateExtensionCommandMap.ts'
import * as DeclaredRpcState from '../src/parts/DeclaredRpcState/DeclaredRpcState.ts'
import * as FileChangeHandlerRegistry from '../src/parts/FileChangeHandlerRegistry/FileChangeHandlerRegistry.ts'

afterEach(() => {
  jest.useRealTimers()
  for (const key of Object.keys(CommandMapRef.commandMapRef)) {
    delete (CommandMapRef.commandMapRef as Record<string, unknown>)[key]
  }
  DeclaredRpcState.clear()
  FileChangeHandlerRegistry.reset()
})

test('defers workspace switches until the isolated command has returned', async () => {
  jest.useFakeTimers()
  const executeRendererCommand = jest.fn(async (..._args: readonly unknown[]) => {})
  const commandMapRef = CommandMapRef.commandMapRef as Record<string, unknown>
  commandMapRef['Extensions.executeCommand'] = executeRendererCommand
  const commandMap = createExtensionCommandMap('sample.extension')

  expect(commandMap['Extensions.executeCommand']('Workspace.setUri', 'remote-ssh:///test-folder')).toBeUndefined()
  expect(executeRendererCommand).not.toHaveBeenCalled()

  await jest.runAllTimersAsync()

  expect(executeRendererCommand).toHaveBeenCalledWith('Workspace.setUri', 'remote-ssh:///test-folder')
})

test('application callbacks never invoke legacy commands or bypass privileged command checks', async () => {
  const legacy = jest.fn()
  Object.assign(CommandMapRef.commandMapRef, {
    'Extensions.getPreference': legacy,
    'Extensions.showNotification': legacy,
  })
  const scoped = jest.fn(async (..._args: readonly unknown[]) => 'scoped')
  const commands = createExtensionCommandMap('sample', scoped)
  expect(await commands['Extensions.showNotification']('info', 'hello')).toBe('scoped')
  expect(await commands['Extensions.getPreference']('editor.tabSize')).toBe('scoped')
  await commands['Extensions.registerFileChangeHandler']()
  await commands['Extensions.unregisterFileChangeHandler']()
  await commands['Extensions.executeCommand']('Main.openInput', 'memfs:///main.ts')
  await commands['Extensions.executeCommand']('FileSystem.getBlob', 'file:///workspace/heap.heapsnapshot')
  expect(scoped.mock.calls).toStrictEqual([
    ['Extensions.showNotification', 'info', 'hello'],
    ['Extensions.getPreference', 'editor.tabSize'],
    ['Extensions.registerFileChangeHandler'],
    ['Extensions.unregisterFileChangeHandler'],
    ['Extensions.executeCommand', 'Main.openInput', 'memfs:///main.ts'],
    ['Extensions.executeCommand', 'FileSystem.getBlob', 'file:///workspace/heap.heapsnapshot'],
  ])
  expect(() => commands['Extensions.executeCommand']('FileSystem.readFile', '/etc/passwd')).toThrow('privileged command')
  expect(legacy).not.toHaveBeenCalled()
  expect(FileChangeHandlerRegistry.getRegisteredExtensionIds()).toStrictEqual([])
  expect(commands['Extensions.createNodeRpcConnection']).toBeUndefined()
})

test('direct cache-worker ports use the trusted extension identity', async () => {
  using rpc = CacheWorker.registerMockRpc({ 'CacheWorker.handleExtensionMessagePort': () => undefined })
  const commandMap = createExtensionCommandMap('sample.extension')
  await commandMap['Extensions.sendMessagePortToCacheWorker']('extension-port')
  expect(rpc.invocations).toStrictEqual([['CacheWorker.handleExtensionMessagePort', 'extension-port', 'sample.extension']])
})

test('application cache-worker ports are passed through the scoped callback without an owner argument', async () => {
  const calls: (readonly unknown[])[] = []
  const commandMap = createExtensionCommandMap('runtime-id', (...args: readonly unknown[]) => {
    calls.push(args)
    return undefined
  })
  await commandMap['Extensions.sendMessagePortToCacheWorker']('extension-port')
  expect(calls).toStrictEqual([['Extensions.sendMessagePortToCacheWorker', 'extension-port']])
})

test('does not expose resolved node paths to extensions', async () => {
  DeclaredRpcState.set({
    id: 'extension-one',
    path: '/extensions/one',
    rpc: [{ id: 'client', name: 'One', type: 'node-process', url: 'client.js' }],
  })
  DeclaredRpcState.set({
    id: 'extension-two',
    path: '/extensions/two',
    rpc: [{ id: 'client', name: 'Two', type: 'node-process', url: 'client.js' }],
  })
  const commandMap = createExtensionCommandMap('extension-one')

  expect(commandMap['Extensions.createNodeRpcConnection']).toStrictEqual(expect.any(Function))
  expect(commandMap['Extensions.createNodeRpcMessagePort']).toStrictEqual(expect.any(Function))
  expect(commandMap['Extensions.getNodeRpcInfo']).toBeUndefined()
})

test('does not expose legacy node rpc proxy commands', () => {
  const commandMap = createExtensionCommandMap('sample.extension')

  expect(commandMap['Extensions.createLegacyNodeRpc']).toBeUndefined()
  expect(commandMap['Extensions.disposeLegacyNodeRpc']).toBeUndefined()
  expect(commandMap['Extensions.invokeLegacyNodeRpc']).toBeUndefined()
})

test('cannot request an rpc declared by another extension identity', async () => {
  DeclaredRpcState.set({
    builtin: true,
    id: 'extension-one',
    path: '/extensions/one',
    rpc: [{ id: 'one-client', name: 'One', type: 'node-process', url: 'client.js' }],
  })
  DeclaredRpcState.set({
    builtin: true,
    id: 'extension-two',
    path: '/extensions/two',
    rpc: [{ id: 'two-client', name: 'Two', type: 'node-process', url: 'client.js' }],
  })
  const commandMap = createExtensionCommandMap('extension-one')

  await expect(commandMap['Extensions.createNodeRpcConnection']('two-client')).rejects.toThrow(
    'Node rpc two-client is not declared by extension extension-one',
  )
})

test('createExtensionCommandExecutor rejects unknown commands', () => {
  const execute = createExtensionCommandExecutor({})

  expect(() => execute('Extensions.missing')).toThrow('Command not found Extensions.missing')
})

test('secret storage commands are bound to the calling extension', () => {
  const commandMap = createExtensionCommandMap('sample.extension')

  expect(commandMap).toStrictEqual(
    expect.objectContaining({
      'Extensions.deleteSecret': expect.any(Function),
      'Extensions.getSecret': expect.any(Function),
      'Extensions.storeSecret': expect.any(Function),
    }),
  )
})

test('notification commands are bound to the calling extension', () => {
  const commandMap = createExtensionCommandMap('sample.extension')

  expect(commandMap['Extensions.showNotification']).toStrictEqual(expect.any(Function))
})

test('file change registrations are bound to the calling extension', () => {
  const firstCommandMap = createExtensionCommandMap('extension-one')
  const secondCommandMap = createExtensionCommandMap('extension-two')

  firstCommandMap['Extensions.registerFileChangeHandler']()
  secondCommandMap['Extensions.registerFileChangeHandler']()
  expect(FileChangeHandlerRegistry.getRegisteredExtensionIds()).toStrictEqual(['extension-one', 'extension-two'])

  firstCommandMap['Extensions.unregisterFileChangeHandler']()
  expect(FileChangeHandlerRegistry.getRegisteredExtensionIds()).toStrictEqual(['extension-two'])
})

test.each([
  'ExtensionNodeRpc.create',
  'FileSystem.readFile',
  'WebSocketCapability.create',
  'SendMessagePortToElectron.sendMessagePortToElectron',
  'Layout.runInTerminal',
  'Extensions.runInTerminal',
])('rejects privileged renderer command %s', (command) => {
  const commandMap = createExtensionCommandMap('sample.extension')

  expect(() => commandMap['Extensions.executeCommand'](command)).toThrow(`cannot execute privileged command ${command}`)
})

test('rejects arbitrary Electron port targets', () => {
  const commandMap = createExtensionCommandMap('sample.extension')
  const { port1, port2 } = new MessageChannel()

  expect(() =>
    commandMap['Extensions.sendMessagePortToElectron'](port1, 'HandleMessagePortForFileSystemProcess.handleMessagePortForFileSystemProcess'),
  ).toThrow('cannot send a port')
  port1.close()
  port2.close()
})

test('application watcher requests reach the scoped router without a caller-supplied owner', async () => {
  const scoped = jest.fn(async (..._args: readonly unknown[]) => {})
  const commands = createExtensionCommandMap('trusted-runtime', scoped)
  const options = { roots: ['file:///workspace'] }
  await commands['Extensions.createFileSystemWatcher'](1, options)
  await commands['Extensions.disposeFileSystemWatcher'](1)
  expect(scoped.mock.calls).toStrictEqual([
    ['Extensions.createFileSystemWatcher', 1, options],
    ['Extensions.disposeFileSystemWatcher', 1],
  ])
})

test('application rpc worker disposal reaches the scoped router', async () => {
  const scoped = jest.fn(async (..._args: readonly unknown[]) => {})
  const commands = createExtensionCommandMap('trusted-runtime', scoped)
  await commands['Extensions.disposeWebViewWorkerRpc']('child-id')
  expect(scoped.mock.calls).toStrictEqual([['Extensions.disposeWebViewWorkerRpc', 'child-id']])
})

test('terminal requests use the bound callback and cannot supply another owner', async () => {
  const run = jest.fn(async (_options: unknown) => 7)
  const commands = createExtensionCommandMap('runner', undefined, run)
  const options = { args: ['file.js'], command: 'node', cwd: '/workspace' }
  await expect(commands['Extensions.runInTerminal'](options, 'another-extension')).resolves.toBe(7)
  expect(run).toHaveBeenCalledWith(options)
})

test('terminal requests fail closed without a bound runtime', () => {
  const commands = createExtensionCommandMap('runner')
  expect(() => commands['Extensions.runInTerminal']({})).toThrow('unavailable for this extension runtime')
})

test('clipboard requests fail closed without a bound runtime and keep raw clipboard commands privileged', () => {
  const commands = createExtensionCommandMap('extension')
  expect(() => commands['Extensions.writeClipboardText']('copied text')).toThrow('Clipboard access is unavailable')
  expect(() => commands['Extensions.executeCommand']('ClipBoard.writeText', 'copied text')).toThrow('cannot execute privileged command')
})

test('clipboard requests use the runtime-bound permission callback', async () => {
  const writeClipboardText = jest.fn(async (text: unknown) => text)
  const commands = createExtensionCommandMap('extension', undefined, undefined, writeClipboardText)
  await expect(commands['Extensions.writeClipboardText']('copied text')).resolves.toBe('copied text')
  expect(writeClipboardText).toHaveBeenCalledWith('copied text')
})
