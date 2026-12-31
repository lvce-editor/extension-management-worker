/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */

import { TransferMessagePortRpcParent, type Rpc } from '@lvce-editor/rpc'
import * as CommandMapRef from '../CommandMapRef/CommandMapRef.ts'
import {
  createExtensionCommandExecutor,
  createExtensionCommandMap,
  type ExtensionCommand,
  type ExtensionCommandMap,
} from '../CreateExtensionCommandMap/CreateExtensionCommandMap.ts'
import * as ExtensionApplicationServices from '../ExtensionApplicationServices/ExtensionApplicationServices.ts'
import * as ExtensionFileWatcher from '../ExtensionFileWatcher/ExtensionFileWatcher.ts'
import * as ExtensionsState from '../ExtensionsState/ExtensionsState.ts'
import { createExtensionWorkerScope } from '../ExtensionWorkerScope/ExtensionWorkerScope.ts'
import * as FileChangeHandlerRegistry from '../FileChangeHandlerRegistry/FileChangeHandlerRegistry.ts'
import { getCacheFileHandle } from '../GetCacheFileHandle/GetCacheFileHandle.ts'
import { handleOutputChannelChange } from '../HandleOutputChannelChange/HandleOutputChannelChange.ts'
import * as IsolatedExtensionHostWorkerState from '../IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'
import * as RendererWorker from '../Rpc/Rpc.ts'
import { runInTerminal } from '../RunInTerminal/RunInTerminal.ts'
import { sendMessagePortToCacheWorker } from '../SendMessagePortToCacheWorker/SendMessagePortToCacheWorker.ts'
import { writeClipboardText } from '../WriteClipboardText/WriteClipboardText.ts'

interface RpcWithIpc extends Rpc {
  readonly ipc?: {
    execute?: ExtensionCommand
  }
}

type CreateRpc = (options: {
  readonly commandMap: ExtensionCommandMap
  readonly isMessagePortOpen: boolean
  readonly send: (port: MessagePort) => Promise<void>
}) => Promise<RpcWithIpc>

type InvokeAndTransfer = (method: string, port: MessagePort, ...params: readonly unknown[]) => Promise<void>

type CreateWorker = (
  extensionId: string,
  absolutePath: string,
  workerName: string,
  contentSecurityPolicy: string,
  application?: ExtensionsState.ExtensionsState,
) => Promise<Rpc>

interface PendingRpc {
  readonly cancel: (error: Error) => void
  readonly promise: Promise<Rpc>
}

const pendingRpcs: Record<string, PendingRpc | undefined> = Object.create(null)

const getPendingKey = (extensionId: string, application?: ExtensionsState.ExtensionsState): string => {
  return JSON.stringify([application?.applicationId ?? null, application?.applicationGeneration ?? null, extensionId])
}

class LaunchCanceledError extends Error {
  constructor(extensionId: string) {
    super(`Extension was removed while starting: ${extensionId}`)
    this.name = 'LaunchCanceledError'
  }
}

// A worker that is terminated while starting never reports that it is ready,
// so everything waiting for it has to be rejected here.
export const cancelPendingRpc = (extensionId: string): void => {
  const key = getPendingKey(extensionId)
  const pending = pendingRpcs[key]
  if (!pending) {
    return
  }
  delete pendingRpcs[key]
  pending.cancel(new LaunchCanceledError(extensionId))
}

export const getPendingExtensionIds = (application: ExtensionsState.ExtensionsState): readonly string[] => {
  return Object.keys(pendingRpcs).flatMap((key) => {
    const [applicationId, generation, extensionId] = JSON.parse(key)
    return applicationId === application.applicationId && generation === application.applicationGeneration ? [extensionId] : []
  })
}

export const getRuntimeId = (extensionId: string, application?: ExtensionsState.ExtensionsState): string => {
  return application?.applicationId === undefined
    ? extensionId
    : JSON.stringify([application.applicationId, application.applicationGeneration, extensionId])
}

const bindCommandMap = (rpc: RpcWithIpc, commandMap: ExtensionCommandMap): Rpc => {
  if (rpc.ipc) {
    rpc.ipc.execute = createExtensionCommandExecutor(commandMap)
  }
  return rpc
}

export const createIsolatedExtensionHostWorker = async (
  extensionId: string,
  absolutePath: string,
  workerName: string,
  contentSecurityPolicy: string,
  createRpc: CreateRpc,
  invokeAndTransfer: InvokeAndTransfer,
  application?: ExtensionsState.ExtensionsState,
): Promise<Rpc> => {
  const runtimeId = getRuntimeId(extensionId, application)
  const invokeCommand =
    application === undefined
      ? undefined
      : (method: string, ...args: readonly unknown[]) => {
          ExtensionsState.assertCurrentApplication(application)
          if (method === 'Extensions.getCacheFileHandle') {
            return getCacheFileHandle(extensionId, args[0] as string)
          }
          if (method === 'Extensions.createFileSystemWatcher') {
            return ExtensionFileWatcher.create(
              extensionId,
              args[0] as number,
              args[1] as Parameters<typeof ExtensionFileWatcher.create>[2],
              application,
            )
          }
          if (method === 'Extensions.disposeFileSystemWatcher') {
            return ExtensionFileWatcher.dispose(extensionId, args[0] as number, application)
          }
          if (method === 'Extensions.handleOutputChannelChange') {
            return handleOutputChannelChange(extensionId, args[0], application.applicationId)
          }
          if (method === 'Extensions.registerFileChangeHandler') {
            return FileChangeHandlerRegistry.register(extensionId, application.applicationId)
          }
          if (method === 'Extensions.unregisterFileChangeHandler') {
            return FileChangeHandlerRegistry.unregister(extensionId, application.applicationId)
          }
          if (method === 'Extensions.sendMessagePortToFileSystemWorker') {
            return ExtensionApplicationServices.createFileSystemPort(application, args[0] as MessagePort, extensionId)
          }
          if (method === 'Extensions.sendMessagePortToCacheWorker') {
            return sendMessagePortToCacheWorker(extensionId, args[0] as MessagePort)
          }
          if (method === 'Extensions.createWebViewWorkerRpc' || method === 'Extensions.createWebViewWorkerRpc2') {
            return ExtensionApplicationServices.createWorker(
              application,
              args[0] as Parameters<typeof ExtensionApplicationServices.createWorker>[1],
              args[1] as MessagePort,
              method === 'Extensions.createWebViewWorkerRpc',
              extensionId,
            )
          }
          if (method === 'Extensions.disposeWebViewWorkerRpc') {
            return ExtensionApplicationServices.disposeWorker(application, args[0], extensionId)
          }
          const invokeApplication = (CommandMapRef.commandMapRef as ExtensionCommandMap)['Extensions.invokeForApplication'] as
            ExtensionCommandMap[string] | undefined
          if (!invokeApplication) {
            throw new Error('Application extension command routing is not initialized')
          }
          return invokeApplication(...([application.applicationId, method, ...args] as never[]))
        }
  const workerScope = application === undefined ? createExtensionWorkerScope(runtimeId) : undefined
  let disposed = false
  const execute =
    invokeCommand ||
    ((method: string, ...args: readonly unknown[]) => (CommandMapRef.commandMapRef as ExtensionCommandMap)[method](...(args as never[])))
  const commandMap = {
    ...createExtensionCommandMap(
      runtimeId,
      invokeCommand,
      (options) => runInTerminal(extensionId, options, execute, application, () => disposed),
      (text) => writeClipboardText(extensionId, text, execute, application, () => disposed),
    ),
    ...workerScope?.commandMap,
  }
  const rpc = await createRpc({
    // PlainMessagePortRpc registers this map process-wide. Bind the restricted
    // callbacks to this port below, never to the shared host command table.
    commandMap: {},
    isMessagePortOpen: true,
    send(port: MessagePort) {
      return invokeAndTransfer(
        'LaunchIsolatedExtensionHostWorker.launchIsolatedExtensionHostWorker',
        port,
        runtimeId,
        absolutePath,
        workerName,
        contentSecurityPolicy,
      )
    },
  })
  bindCommandMap(rpc, commandMap as unknown as ExtensionCommandMap)
  const disposeRpc = rpc.dispose.bind(rpc)
  return {
    ...rpc,
    dispose: async () => {
      disposed = true
      // Start both cleanups even if one fails; scope disposal also rejects late callbacks.
      const results = await Promise.allSettled([Promise.try(() => workerScope?.dispose()), Promise.try(disposeRpc)])
      const errors = results.filter((result) => result.status === 'rejected').map((result) => result.reason)
      if (errors.length > 0) throw new AggregateError(errors, 'Failed to dispose extension runtime')
    },
  }
}

const createWorker: CreateWorker = (extensionId, absolutePath, workerName, contentSecurityPolicy, application) => {
  return createIsolatedExtensionHostWorker(
    extensionId,
    absolutePath,
    workerName,
    contentSecurityPolicy,
    TransferMessagePortRpcParent.create,
    RendererWorker.invokeAndTransfer,
    application,
  )
}

const disposeLateRpc = async (created: Promise<Rpc>): Promise<void> => {
  try {
    const rpc = await created
    await rpc.dispose()
  } catch {
    // The launch was canceled, so its errors are not relevant.
  }
}

const waitForLaunch = async (created: Promise<Rpc>, canceled: Promise<never>): Promise<Rpc> => {
  try {
    return await Promise.race([created, canceled])
  } catch (error) {
    if (error instanceof LaunchCanceledError) {
      // The worker can still become ready after the cancellation.
      void disposeLateRpc(created)
    }
    throw error
  }
}

const createAndStoreRpc = async (
  extensionId: string,
  absolutePath: string,
  workerName: string,
  contentSecurityPolicy: string,
  create: CreateWorker,
  canceled: Promise<never>,
  application?: ExtensionsState.ExtensionsState,
): Promise<Rpc> => {
  try {
    const created =
      application === undefined
        ? create(extensionId, absolutePath, workerName, contentSecurityPolicy)
        : create(extensionId, absolutePath, workerName, contentSecurityPolicy, application)
    const rpc = await waitForLaunch(created, canceled)
    if (application !== undefined) {
      try {
        ExtensionsState.assertCurrentApplication(application)
      } catch (error) {
        await Promise.allSettled([
          rpc.dispose(),
          RendererWorker.invoke('LaunchIsolatedExtensionHostWorker.disposeIsolatedExtensionHostWorker', getRuntimeId(extensionId, application)),
        ])
        throw error
      }
    }
    IsolatedExtensionHostWorkerState.set(extensionId, rpc, application?.applicationId)
    return rpc
  } catch (error) {
    if (error instanceof LaunchCanceledError) {
      throw error
    }
    console.error(`[extension-management-worker] ${extensionId} failed to activate`, error)
    throw error
  }
}

export const getOrCreateIsolatedExtensionHostWorker = async (
  extensionId: string,
  absolutePath: string,
  workerName = '',
  contentSecurityPolicy = '',
  create: CreateWorker = createWorker,
  applicationId?: string,
): Promise<Rpc> => {
  const application = applicationId === undefined ? undefined : ExtensionsState.get(applicationId)
  const existingRpc = IsolatedExtensionHostWorkerState.get(extensionId, applicationId)
  if (existingRpc) {
    return existingRpc
  }
  const key = getPendingKey(extensionId, application)
  const pendingRpc = pendingRpcs[key]
  if (pendingRpc !== undefined) {
    return pendingRpc.promise
  }
  const { promise: canceled, reject: cancel } = Promise.withResolvers<never>()
  const newRpc = createAndStoreRpc(extensionId, absolutePath, workerName, contentSecurityPolicy, create, canceled, application)
  const entry: PendingRpc = { cancel, promise: newRpc }
  pendingRpcs[key] = entry
  try {
    return await newRpc
  } finally {
    if (pendingRpcs[key] === entry) {
      delete pendingRpcs[key]
    }
  }
}
