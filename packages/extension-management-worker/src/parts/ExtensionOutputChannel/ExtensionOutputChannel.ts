/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */

import type { Rpc } from '@lvce-editor/rpc'
import { RendererWorker } from '@lvce-editor/rpc-registry'
import type { ExtensionsState } from '../ExtensionsState/ExtensionsState.ts'
import { getAllExtensionsWithState } from '../GetAllExtensionsWithState/GetAllExtensionsWithState.ts'
import { getExtensionId, getRpc } from '../GetIsolatedExtensionHostWorkerRpc/GetIsolatedExtensionHostWorkerRpc.ts'
import { getOutputChannelUri, outputChannelProtocol } from '../GetOutputChannelUri/GetOutputChannelUri.ts'
import { getRuntimeContext } from '../GetRuntimeContext/GetRuntimeContext.ts'
import { invokeUnlessRemoved } from '../InvokeUnlessRemoved/InvokeUnlessRemoved.ts'
import * as IsExtensionIsolated from '../IsExtensionIsolated/IsExtensionIsolated.ts'

const outputChannelRegistrySnapshotCommand = 'ExtensionApi.getOutputChannelRegistrySnapshot'

interface OutputChannelContribution {
  readonly id?: string
  readonly label?: string
  readonly parseLinks?: boolean
}

interface ExtensionManifest {
  readonly disabled?: boolean
  readonly id?: string
  readonly isolated?: boolean
  readonly outputChannels?: readonly OutputChannelContribution[]
  readonly workspaceTransport?: { readonly scheme?: string }
}

interface RegisteredOutputChannel {
  readonly id?: string
}

interface OutputChannelRegistrySnapshot {
  readonly outputChannels?: readonly RegisteredOutputChannel[]
}

export interface OutputChannelProvider {
  readonly id: string
  readonly label: string
  readonly parseLinks?: boolean
  readonly uri: string
}

const hasOutputChannels = (extension: ExtensionManifest): boolean => {
  return (
    !extension.disabled &&
    IsExtensionIsolated.isExtensionIsolated(extension) &&
    Array.isArray(extension.outputChannels) &&
    extension.outputChannels.length > 0
  )
}

const isCommandNotFoundError = (error: unknown, command: string): boolean => {
  return error instanceof Error && error.message.includes(`Command not found ${command}`)
}

// The snapshot comes from the extension host over RPC and can be missing.
const getRegisteredOutputChannelIds = (snapshot: OutputChannelRegistrySnapshot | null | undefined): ReadonlySet<string> => {
  if (!snapshot || !Array.isArray(snapshot.outputChannels)) {
    return new Set()
  }
  return new Set(snapshot.outputChannels.map((outputChannel) => outputChannel.id).filter((id): id is string => typeof id === 'string'))
}

const getExtensionOutputChannelProviders = async (
  extension: ExtensionManifest,
  assetDir: string,
  platform: number,
): Promise<readonly OutputChannelProvider[]> => {
  const extensionId = getExtensionId(extension)
  const rpc = await getRpc(extension, assetDir, platform)
  let snapshot: OutputChannelRegistrySnapshot
  try {
    snapshot = await rpc.invoke(outputChannelRegistrySnapshotCommand)
  } catch (error) {
    if (isCommandNotFoundError(error, outputChannelRegistrySnapshotCommand)) {
      return []
    }
    throw error
  }
  const registeredIds = getRegisteredOutputChannelIds(snapshot)
  const outputChannels = extension.outputChannels || []
  return outputChannels
    .filter(
      (outputChannel): outputChannel is Required<OutputChannelContribution> =>
        typeof outputChannel.id === 'string' && typeof outputChannel.label === 'string' && registeredIds.has(outputChannel.id),
    )
    .map((outputChannel) => ({
      id: outputChannel.id,
      label: outputChannel.label,
      ...(typeof outputChannel.parseLinks === 'boolean' && { parseLinks: outputChannel.parseLinks }),
      uri: getOutputChannelUri(extensionId, outputChannel.id),
    }))
}

export const getOutputChannelProviders = async (extensionsState: ExtensionsState): Promise<readonly OutputChannelProvider[]> => {
  const { assetDir, platform } = await getRuntimeContext('', extensionsState.platform, extensionsState.applicationId)
  const extensions = await getAllExtensionsWithState(extensionsState, assetDir, platform)
  const hasWorkspaceTransport = extensions.some((extension) => extension.workspaceTransport?.scheme)
  let workspaceUri = ''
  if (hasWorkspaceTransport) {
    if (extensionsState.applicationId === undefined) {
      workspaceUri = await RendererWorker.invoke('Workspace.getUri')
    } else {
      workspaceUri = await RendererWorker.invoke('Application.execute', extensionsState.applicationId, 'Workspace.getUri')
    }
  }
  const workspaceScheme = typeof workspaceUri === 'string' && URL.canParse(workspaceUri) ? new URL(workspaceUri).protocol.slice(0, -1) : ''
  const outputExtensions = extensions.filter(
    (extension) => hasOutputChannels(extension) && (!extension.workspaceTransport?.scheme || extension.workspaceTransport.scheme === workspaceScheme),
  )
  const providers = await Promise.all(outputExtensions.map((extension) => getExtensionOutputChannelProviders(extension, assetDir, platform)))
  return providers.flat()
}

const parseOutputChannelUri = (uri: string): readonly [extensionId: string, outputChannelId: string] => {
  if (!uri.startsWith(outputChannelProtocol)) {
    throw new Error(`Invalid extension output uri ${uri}`)
  }
  const value = uri.slice(outputChannelProtocol.length)
  const separatorIndex = value.indexOf('/')
  if (separatorIndex === -1) {
    throw new Error(`Invalid extension output uri ${uri}`)
  }
  const extensionId = decodeURIComponent(value.slice(0, separatorIndex))
  const outputChannelId = decodeURIComponent(value.slice(separatorIndex + 1))
  if (!extensionId || !outputChannelId) {
    throw new Error(`Invalid extension output uri ${uri}`)
  }
  return [extensionId, outputChannelId]
}

interface ResolvedOutputChannel {
  readonly extensionId: string
  readonly outputChannelId: string
  readonly rpc: Rpc
}

const resolveOutputChannel = async (extensionsState: ExtensionsState, uri: string): Promise<ResolvedOutputChannel> => {
  const [extensionId, outputChannelId] = parseOutputChannelUri(uri)
  const { assetDir, platform } = await getRuntimeContext('', extensionsState.platform, extensionsState.applicationId)
  const extensions = await getAllExtensionsWithState(extensionsState, assetDir, platform)
  const extension = extensions.find((candidate) => getExtensionId(candidate) === extensionId && hasOutputChannels(candidate))
  const isContributed = extension?.outputChannels?.some((outputChannel: OutputChannelContribution) => outputChannel.id === outputChannelId)
  if (!extension || !isContributed) {
    throw new Error(`Output channel ${outputChannelId} is not contributed by extension ${extensionId}`)
  }
  const rpc = await getRpc(extension, assetDir, platform)
  return { extensionId, outputChannelId, rpc }
}

export const clearOutputChannel = async (extensionsState: ExtensionsState, uri: string): Promise<void> => {
  const { extensionId, outputChannelId, rpc } = await resolveOutputChannel(extensionsState, uri)
  const didClear = await rpc.invoke('ExtensionApi.clearOutputChannel', outputChannelId)
  if (didClear !== true) {
    throw new TypeError(`Output channel ${outputChannelId} is not registered by extension ${extensionId}`)
  }
}

export const readOutputChannel = async (extensionsState: ExtensionsState, uri: string): Promise<string> => {
  const { extensionId, outputChannelId, rpc } = await resolveOutputChannel(extensionsState, uri)
  const logs = await invokeUnlessRemoved(rpc, 'ExtensionApi.getOutputChannelLogs', outputChannelId)
  if (typeof logs !== 'string') {
    throw new TypeError(`Output channel ${outputChannelId} is not registered by extension ${extensionId}`)
  }
  return logs
}
