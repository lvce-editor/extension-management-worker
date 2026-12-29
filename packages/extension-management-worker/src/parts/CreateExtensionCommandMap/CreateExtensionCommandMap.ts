import * as CommandMapRef from '../CommandMapRef/CommandMapRef.ts'
import { createNodeRpcConnection, createNodeRpcMessagePort } from '../CreateNodeRpcConnection/CreateNodeRpcConnection.ts'
import * as ExtensionFileWatcher from '../ExtensionFileWatcher/ExtensionFileWatcher.ts'
import { extensionViewPortCommand } from '../ExtensionViewPortCommand/ExtensionViewPortCommand.ts'
import * as FileChangeHandlerRegistry from '../FileChangeHandlerRegistry/FileChangeHandlerRegistry.ts'
import { getCacheFileHandle } from '../GetCacheFileHandle/GetCacheFileHandle.ts'
import { handleOutputChannelChange } from '../HandleOutputChannelChange/HandleOutputChannelChange.ts'
import { handleUncaughtExtensionError } from '../HandleUncaughtExtensionError/HandleUncaughtExtensionError.ts'
import { createNotification } from '../Notifications/Notifications.ts'
import { deleteSecret, getSecret, storeSecret } from '../SecretStorage/SecretStorage.ts'
import { sendMessagePortToCacheWorker } from '../SendMessagePortToCacheWorker/SendMessagePortToCacheWorker.ts'

export type ExtensionCommand = (method: string, ...args: readonly unknown[]) => unknown
export type ExtensionCommandMap = Readonly<Record<string, (...args: readonly unknown[]) => unknown>>

class CommandNotFoundError extends Error {
  constructor(command: string) {
    super(`Command not found ${command}`)
    Object.defineProperty(this, 'name', {
      value: 'CommandNotFoundError',
    })
  }
}

const workspaceSetUriCommand = 'Workspace.setUri'
const allowedFileSystemCommands = new Set(['FileSystem.getBlob'])
const privilegedCommandPrefixes = [
  'ElectronNet.',
  'ClipBoard.',
  'DebugSharedProcess.',
  'Developer.',
  'Electron',
  'Exec.',
  'ExtensionNodeRpc.',
  'FileSystem',
  'FileWatcher.',
  'IpcParent.',
  'PlatformPaths.',
  'PersistentFileHandle.',
  'Process.',
  'RebuildNodePty.',
  'SearchProcess.',
  'SendMessagePort',
  'SharedProcess.',
  'TerminalProcess.',
  'Layout.runInTerminal',
  'Extensions.runInTerminal',
  'Transferrable.',
  'WebSocketCapability.',
  'WebView.compat',
]

const invokeGlobalCommand = (method: string, ...params: readonly unknown[]): unknown => {
  // Extensions can invoke any method name, so the lookup can miss.
  const command = (CommandMapRef.commandMapRef as ExtensionCommandMap)[method] as ExtensionCommandMap[string] | undefined
  if (!command) {
    throw new CommandNotFoundError(method)
  }
  return command(...params)
}

const executeDeferredCommand = async (invokeCommand: ExtensionCommand, id: string, args: readonly unknown[]): Promise<void> => {
  try {
    await invokeCommand('Extensions.executeCommand', id, ...args)
  } catch (error) {
    await handleUncaughtExtensionError(error)
  }
}

const executeCommand = (invokeCommand: ExtensionCommand, id: string, ...args: readonly unknown[]): unknown => {
  if (!allowedFileSystemCommands.has(id) && privilegedCommandPrefixes.some((prefix) => id.startsWith(prefix))) {
    throw new Error(`Isolated extensions cannot execute privileged command ${id}`)
  }
  if (id === workspaceSetUriCommand) {
    setTimeout(() => {
      void executeDeferredCommand(invokeCommand, id, args).catch(() => {})
    }, 0)
    return undefined
  }
  return invokeCommand('Extensions.executeCommand', id, ...args)
}

export const createExtensionCommandMap = (
  extensionId: string,
  invokeCommand: ExtensionCommand = invokeGlobalCommand,
  runTerminal?: (options: unknown) => Promise<unknown>,
  writeClipboardText?: (text: unknown) => Promise<unknown>,
): ExtensionCommandMap => {
  const terminalCommands = {
    'Extensions.runInTerminal': (options: unknown): Promise<unknown> => {
      if (!runTerminal) throw new Error('Terminal execution is unavailable for this extension runtime')
      return runTerminal(options)
    },
  }
  const inheritedCommands =
    invokeCommand === invokeGlobalCommand
      ? CommandMapRef.commandMapRef
      : Object.fromEntries(
          Object.keys(CommandMapRef.commandMapRef).map((method) => [method, (...args: readonly unknown[]) => invokeCommand(method, ...args)]),
        )
  if (invokeCommand !== invokeGlobalCommand) {
    // Application runtimes must not bypass the scoped router through a legacy
    // callback (notifications, secrets, file watchers, or privileged node ports).
    return {
      ...inheritedCommands,
      ...terminalCommands,
      'Extensions.createFileSystemWatcher': (clientId: number, options: Parameters<typeof ExtensionFileWatcher.create>[2]) =>
        invokeCommand('Extensions.createFileSystemWatcher', clientId, options),
      'Extensions.disposeFileSystemWatcher': (clientId: number) => invokeCommand('Extensions.disposeFileSystemWatcher', clientId),
      'Extensions.disposeWebViewWorkerRpc': (id: unknown) => invokeCommand('Extensions.disposeWebViewWorkerRpc', id),
      'Extensions.executeCommand': (id: string, ...args: readonly unknown[]) => executeCommand(invokeCommand, id, ...args),
      'Extensions.getCacheFileHandle': (name: string) => invokeCommand('Extensions.getCacheFileHandle', name),
      'Extensions.handleOutputChannelChange': (outputChannelId: unknown) => invokeCommand('Extensions.handleOutputChannelChange', outputChannelId),
      'Extensions.registerFileChangeHandler': () => invokeCommand('Extensions.registerFileChangeHandler'),
      'Extensions.sendMessagePortToCacheWorker': (port: MessagePort) => invokeCommand('Extensions.sendMessagePortToCacheWorker', port),
      'Extensions.unregisterFileChangeHandler': () => invokeCommand('Extensions.unregisterFileChangeHandler'),
      'Extensions.writeClipboardText': (text: unknown): Promise<unknown> => {
        if (!writeClipboardText) throw new Error('Clipboard access is unavailable for this extension runtime')
        return writeClipboardText(text)
      },
    } as unknown as ExtensionCommandMap
  }
  return {
    ...inheritedCommands,
    ...terminalCommands,
    'Extensions.createFileSystemWatcher'(clientId: number, options: Parameters<typeof ExtensionFileWatcher.create>[2]) {
      return ExtensionFileWatcher.create(extensionId, clientId, options)
    },
    'Extensions.createNodeRpcConnection'(rpcId: string) {
      return createNodeRpcConnection(extensionId, rpcId)
    },
    'Extensions.createNodeRpcMessagePort'(rpcId: string, port: MessagePort) {
      return createNodeRpcMessagePort(extensionId, rpcId, port)
    },
    'Extensions.deleteSecret'(key: string) {
      return deleteSecret(extensionId, key)
    },
    'Extensions.disposeFileSystemWatcher'(clientId: number) {
      return ExtensionFileWatcher.dispose(extensionId, clientId)
    },
    'Extensions.executeCommand'(id: string, ...args: readonly unknown[]) {
      return executeCommand(invokeCommand, id, ...args)
    },
    'Extensions.getCacheFileHandle'(name: string) {
      return getCacheFileHandle(extensionId, name)
    },
    'Extensions.getSecret'(key: string) {
      return getSecret(extensionId, key)
    },
    'Extensions.handleOutputChannelChange'(outputChannelId: unknown) {
      handleOutputChannelChange(extensionId, outputChannelId)
    },
    'Extensions.registerFileChangeHandler'() {
      FileChangeHandlerRegistry.register(extensionId)
    },
    'Extensions.sendMessagePortToCacheWorker'(port: MessagePort) {
      return sendMessagePortToCacheWorker(extensionId, port)
    },
    'Extensions.sendMessagePortToElectron'(port: MessagePort, initialCommand: string) {
      if (initialCommand !== extensionViewPortCommand) {
        throw new Error(`Isolated extensions cannot send a port using ${initialCommand}`)
      }
      return invokeGlobalCommand('Extensions.sendMessagePortToElectron', port, initialCommand)
    },
    'Extensions.showNotification'(type: string, message: string) {
      return createNotification(extensionId, type, message)
    },
    'Extensions.storeSecret'(key: string, value: string) {
      return storeSecret(extensionId, key, value)
    },
    'Extensions.unregisterFileChangeHandler'() {
      FileChangeHandlerRegistry.unregister(extensionId)
    },
    'Extensions.writeClipboardText': (text: unknown): Promise<unknown> => {
      if (!writeClipboardText) throw new Error('Clipboard access is unavailable for this extension runtime')
      return writeClipboardText(text)
    },
  } as unknown as ExtensionCommandMap
}

export const createExtensionCommandExecutor = (commandMap: ExtensionCommandMap): ExtensionCommand => {
  return (method: string, ...params: readonly unknown[]): unknown => {
    // Extensions can invoke any method name, so the lookup can miss.
    const command = commandMap[method] as ExtensionCommandMap[string] | undefined
    if (!command) {
      throw new CommandNotFoundError(method)
    }
    return command(...params)
  }
}
