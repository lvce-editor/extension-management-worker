/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */

import type { Rpc } from '@lvce-editor/rpc'
import type { ExtensionsState } from '../ExtensionsState/ExtensionsState.ts'
import { executeLanguageServerCodeAction } from '../ExecuteLanguageServerCodeAction/ExecuteLanguageServerCodeAction.ts'
import { executeLanguageServerDefinition } from '../ExecuteLanguageServerDefinition/ExecuteLanguageServerDefinition.ts'
import { executeLanguageServerDocumentSymbols } from '../ExecuteLanguageServerDocumentSymbols/ExecuteLanguageServerDocumentSymbols.ts'
import { executeLanguageServerReferences } from '../ExecuteLanguageServerReferences/ExecuteLanguageServerReferences.ts'
import { contributesOptionalLanguageServer, executeOptionalLanguageServer } from '../ExecuteOptionalLanguageServer/ExecuteOptionalLanguageServer.ts'
import { getAllExtensionsWithState } from '../GetAllExtensionsWithState/GetAllExtensionsWithState.ts'
import { getRpc } from '../GetIsolatedExtensionHostWorkerRpc/GetIsolatedExtensionHostWorkerRpc.ts'
import { getRuntimeContext } from '../GetRuntimeContext/GetRuntimeContext.ts'
import * as IsExtensionIsolated from '../IsExtensionIsolated/IsExtensionIsolated.ts'

interface ExtensionManifest {
  readonly activation?: readonly string[]
  readonly browser?: string
  readonly builtin?: boolean
  readonly codeActions?: readonly unknown[]
  readonly disabled?: boolean
  readonly id?: string
  readonly isWeb?: boolean
  readonly languageServers?: readonly {
    readonly id?: string
    readonly languageId?: string
  }[]
  readonly optionalLanguageServers?: readonly { readonly connectionId?: string; readonly id?: string; readonly languageId?: string }[]
  readonly path?: string
  readonly uri?: string
}

export interface TextDocument {
  readonly languageId: string
  readonly text?: string
  readonly uri?: string
}

export interface LanguageProviderResult {
  readonly found: boolean
  readonly result?: unknown
}

const activationEventByKind: Readonly<Record<string, string>> = {
  'brace completion': 'onBraceCompletion',
  'closing tag': 'onClosingTag',
  definition: 'onDefinition',
  'document symbol': 'onDocumentSymbol',
  'file reference': 'onFileReferences',
  implementation: 'onImplementation',
  reference: 'onReferences',
  rename: 'onRename',
  'tab completion': 'onTabCompletion',
  'type definition': 'onTypeDefinition',
}

const contributesCodeActionProvider = (extension: ExtensionManifest, languageId: string): boolean => {
  const hasCodeActionActivation = extension.activation?.includes(`onCodeAction:${languageId}`)
  const hasLegacyCodeActions = Array.isArray(extension.codeActions) && extension.activation?.includes(`onLanguage:${languageId}`)
  return Boolean(hasCodeActionActivation || hasLegacyCodeActions)
}

const contributesLanguageServer = (extension: ExtensionManifest, languageId: string): boolean => {
  return Boolean(extension.languageServers?.some((languageServer) => languageServer.languageId === languageId))
}

const contributesLanguageProvider = (extension: ExtensionManifest, kind: string, languageId: string): boolean => {
  if (kind === 'file reference') {
    return contributesExplicitLanguageProvider(extension, kind, languageId)
  }
  if (contributesOptionalLanguageServer(extension, languageId)) {
    return true
  }
  if (kind === 'code action') {
    return contributesCodeActionProvider(extension, languageId) || contributesLanguageServer(extension, languageId)
  }
  if (['definition', 'document symbol', 'reference'].includes(kind) && contributesLanguageServer(extension, languageId)) {
    return true
  }
  const activationEvent = activationEventByKind[kind] || 'onLanguage'
  return Array.isArray(extension.activation) && extension.activation.includes(`${activationEvent}:${languageId}`)
}

const getMatchingExtensions = async (
  extensionsState: ExtensionsState,
  kind: string,
  textDocument: TextDocument,
  assetDir: string,
  platform: number,
): Promise<readonly ExtensionManifest[]> => {
  const contributes = (extension: ExtensionManifest): boolean =>
    IsExtensionIsolated.isExtensionIsolated(extension) && contributesLanguageProvider(extension, kind, textDocument.languageId)
  // Filtering by contribution first skips resolving extension enablement (a
  // file system and workspace round trip) when no extension provides this
  // language feature, for example for each typing pause in a plain text file.
  const extensions = await getAllExtensionsWithState(extensionsState, assetDir, platform, undefined, contributes)
  return extensions.filter((extension): boolean => !extension.disabled && contributes(extension))
}

const executeRpcLanguageProvider = async (
  rpc: Rpc,
  kind: string,
  methodName: string,
  textDocument: TextDocument,
  args: readonly unknown[],
): Promise<unknown> => {
  return rpc.invoke('ExtensionApi.executeLanguageProvider', kind, methodName, textDocument, ...args)
}

const contributesExplicitLanguageProvider = (extension: ExtensionManifest, kind: string, languageId: string): boolean => {
  if (kind === 'code action') {
    return contributesCodeActionProvider(extension, languageId)
  }
  const activationEvent = activationEventByKind[kind] || 'onLanguage'
  return Array.isArray(extension.activation) && extension.activation.includes(`${activationEvent}:${languageId}`)
}

const executeExtensionCodeActionProviders = async (
  rpc: Rpc,
  extension: ExtensionManifest,
  textDocument: TextDocument,
  offset: number,
): Promise<readonly unknown[]> => {
  const providers: Promise<unknown>[] = []
  if (contributesExplicitLanguageProvider(extension, 'code action', textDocument.languageId)) {
    providers.push(executeRpcLanguageProvider(rpc, 'code action', 'provideCodeActions', textDocument, [offset]))
  }
  if (contributesLanguageServer(extension, textDocument.languageId)) {
    providers.push(executeLanguageServerCodeAction(rpc, extension, textDocument, offset))
  }
  const results = await Promise.all(providers)
  const actions: unknown[] = []
  for (const result of results) {
    if (!Array.isArray(result)) {
      throw new TypeError('Code action provider result must be an array')
    }
    actions.push(...result)
  }
  return actions
}

const executeDefaultExtensionLanguageProvider = async (
  rpc: Rpc,
  extension: ExtensionManifest,
  kind: string,
  methodName: string,
  textDocument: TextDocument,
  args: readonly unknown[],
): Promise<unknown> => {
  if (kind === 'code action') {
    const offset = typeof args[0] === 'number' ? args[0] : 0
    return executeExtensionCodeActionProviders(rpc, extension, textDocument, offset)
  }
  if (kind === 'definition' && !contributesExplicitLanguageProvider(extension, kind, textDocument.languageId)) {
    const offset = typeof args[0] === 'number' ? args[0] : 0
    return executeLanguageServerDefinition(rpc, extension, textDocument, offset)
  }
  if (kind === 'document symbol' && !contributesExplicitLanguageProvider(extension, kind, textDocument.languageId)) {
    return executeLanguageServerDocumentSymbols(rpc, extension, textDocument)
  }
  if (kind === 'reference' && !contributesExplicitLanguageProvider(extension, kind, textDocument.languageId)) {
    const offset = typeof args[0] === 'number' ? args[0] : 0
    return executeLanguageServerReferences(rpc, extension, textDocument, offset)
  }
  return executeRpcLanguageProvider(rpc, kind, methodName, textDocument, args)
}

const executeExtensionLanguageProvider = async (
  rpc: Rpc,
  extension: ExtensionManifest,
  kind: string,
  methodName: string,
  textDocument: TextDocument,
  args: readonly unknown[],
): Promise<unknown> => {
  if (kind === 'file reference') {
    return executeRpcLanguageProvider(rpc, kind, methodName, textDocument, args)
  }
  const optional = await executeOptionalLanguageServer(rpc, extension, kind, methodName, textDocument, args)
  if (optional.handled) {
    return optional.result
  }
  if (
    contributesOptionalLanguageServer(extension, textDocument.languageId) &&
    !contributesExplicitLanguageProvider(extension, kind, textDocument.languageId)
  ) {
    return kind === 'code action' ? [] : undefined
  }
  return executeDefaultExtensionLanguageProvider(rpc, extension, kind, methodName, textDocument, args)
}

export const executeLanguageProvider = async (
  extensionsState: ExtensionsState,
  kind: string,
  methodName: string,
  textDocument: TextDocument,
  ...args: readonly unknown[]
): Promise<LanguageProviderResult> => {
  const { assetDir, platform } = await getRuntimeContext('', extensionsState.platform)
  const extensions = await getMatchingExtensions(extensionsState, kind, textDocument, assetDir, platform)
  if (extensions.length === 0) {
    return { found: false }
  }
  const extension = extensions[0]
  const rpc = await getRpc(extension, assetDir, platform)
  const result = await executeExtensionLanguageProvider(rpc, extension, kind, methodName, textDocument, args)
  return { found: true, result }
}

export const executeCodeActionProviders = async (
  extensionsState: ExtensionsState,
  textDocument: TextDocument,
  offset: number,
): Promise<readonly unknown[]> => {
  const { assetDir, platform } = await getRuntimeContext('', extensionsState.platform)
  const extensions = await getMatchingExtensions(extensionsState, 'code action', textDocument, assetDir, platform)
  const rpcs = await Promise.all(extensions.map((extension) => getRpc(extension, assetDir, platform)))
  const results = await Promise.all(
    rpcs.map((rpc, index) => executeExtensionLanguageProvider(rpc, extensions[index], 'code action', 'provideCodeActions', textDocument, [offset])),
  )
  const actions: unknown[] = []
  for (const result of results) {
    if (!Array.isArray(result)) {
      throw new TypeError('Code action provider result must be an array')
    }
    actions.push(...result)
  }
  return actions
}

export const executeOrganizeImportsProvider = async (
  extensionsState: ExtensionsState,
  textDocument: TextDocument,
): Promise<LanguageProviderResult> => {
  const { assetDir, platform } = await getRuntimeContext('', extensionsState.platform)
  const extensions = await getMatchingExtensions(extensionsState, 'code action', textDocument, assetDir, platform)
  if (extensions.length === 0) {
    return { found: false }
  }
  const rpc = await getRpc(extensions[0], assetDir, platform)
  const optional = await executeOptionalLanguageServer(rpc, extensions[0], 'source action', '', textDocument, ['source.organizeImports'])
  const result = optional.handled ? optional.result : await rpc.invoke('ExtensionApi.executeOrganizeImportsProvider', textDocument)
  return { found: true, result }
}

export const executeSourceActionProvider = async (
  extensionsState: ExtensionsState,
  textDocument: TextDocument,
  kind: string,
): Promise<LanguageProviderResult> => {
  const { assetDir, platform } = await getRuntimeContext('', extensionsState.platform)
  const extensions = await getMatchingExtensions(extensionsState, 'code action', textDocument, assetDir, platform)
  if (extensions.length === 0) {
    return { found: false }
  }
  const rpc = await getRpc(extensions[0], assetDir, platform)
  const optional = await executeOptionalLanguageServer(rpc, extensions[0], 'source action', '', textDocument, [kind])
  const result = optional.handled ? optional.result : await rpc.invoke('ExtensionApi.executeSourceActionProvider', textDocument, kind)
  return { found: true, result }
}
