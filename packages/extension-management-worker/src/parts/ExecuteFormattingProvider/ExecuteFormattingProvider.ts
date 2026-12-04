/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */

import type { Rpc } from '@lvce-editor/rpc'
import type { ExtensionsState } from '../ExtensionsState/ExtensionsState.ts'
import { executeLanguageServerFormatting } from '../ExecuteLanguageServerFormatting/ExecuteLanguageServerFormatting.ts'
import { contributesOptionalLanguageServer, executeOptionalLanguageServer } from '../ExecuteOptionalLanguageServer/ExecuteOptionalLanguageServer.ts'
import { getAllExtensionsWithState } from '../GetAllExtensionsWithState/GetAllExtensionsWithState.ts'
import { getRpc } from '../GetIsolatedExtensionHostWorkerRpc/GetIsolatedExtensionHostWorkerRpc.ts'
import { getRuntimeContext } from '../GetRuntimeContext/GetRuntimeContext.ts'
import * as IsExtensionIsolated from '../IsExtensionIsolated/IsExtensionIsolated.ts'

interface FormattingProviderContribution {
  readonly languageId?: string
}

interface ExtensionManifest {
  readonly browser?: string
  readonly builtin?: boolean
  readonly disabled?: boolean
  readonly formattingProviders?: readonly FormattingProviderContribution[]
  readonly id?: string
  readonly isWeb?: boolean
  readonly languageServers?: readonly FormattingProviderContribution[]
  readonly optionalLanguageServers?: readonly { readonly connectionId?: string; readonly id?: string; readonly languageId?: string }[]
  readonly path?: string
  readonly uri?: string
}

export interface TextDocument {
  readonly languageId: string
}

const contributesFormattingProvider = (extension: ExtensionManifest, languageId: string): boolean => {
  return Array.isArray(extension.formattingProviders) && extension.formattingProviders.some((provider) => provider.languageId === languageId)
}

const contributesLanguageServer = (extension: ExtensionManifest, languageId: string): boolean => {
  return Array.isArray(extension.languageServers) && extension.languageServers.some((languageServer) => languageServer.languageId === languageId)
}

const getMatchingExtensions = async (
  extensionsState: ExtensionsState,
  textDocument: TextDocument,
  assetDir: string,
  platform: number,
): Promise<readonly ExtensionManifest[]> => {
  const extensions = await getAllExtensionsWithState(extensionsState, assetDir, platform)
  return extensions.filter(
    (extension): boolean =>
      !extension.disabled &&
      IsExtensionIsolated.isExtensionIsolated(extension) &&
      (contributesFormattingProvider(extension, textDocument.languageId) ||
        contributesLanguageServer(extension, textDocument.languageId) ||
        contributesOptionalLanguageServer(extension, textDocument.languageId)),
  )
}

const executeRpcFormattingProvider = async (rpc: Rpc, textDocument: TextDocument, args: readonly unknown[]): Promise<readonly unknown[]> => {
  return rpc.invoke('ExtensionApi.executeFormattingProvider', textDocument, ...args)
}

const executeExtensionFormattingProvider = async (
  rpc: Rpc,
  extension: ExtensionManifest,
  textDocument: TextDocument,
  args: readonly unknown[],
): Promise<readonly unknown[]> => {
  const optional = await executeOptionalLanguageServer(rpc, extension, 'formatting', '', textDocument, args)
  if (optional.handled) {
    return optional.result as readonly unknown[]
  }
  if (contributesLanguageServer(extension, textDocument.languageId)) {
    return executeLanguageServerFormatting(rpc, extension, textDocument)
  }
  return contributesFormattingProvider(extension, textDocument.languageId) ? executeRpcFormattingProvider(rpc, textDocument, args) : []
}

export const executeFormattingProvider = async (
  extensionsState: ExtensionsState,
  textDocument: TextDocument,
  ...args: readonly unknown[]
): Promise<readonly unknown[]> => {
  const { assetDir, platform } = await getRuntimeContext('', extensionsState.platform)
  const extensions = await getMatchingExtensions(extensionsState, textDocument, assetDir, platform)
  const rpcs = await Promise.all(extensions.map((extension) => getRpc(extension, assetDir, platform)))
  const results = await Promise.all(rpcs.map((rpc, index) => executeExtensionFormattingProvider(rpc, extensions[index], textDocument, args)))
  return results[0] || []
}
