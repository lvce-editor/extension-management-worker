/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */

import type { Rpc } from '@lvce-editor/rpc'
import type { ExtensionsState } from '../ExtensionsState/ExtensionsState.ts'
import { contributesOptionalLanguageServer, executeOptionalLanguageServer } from '../ExecuteOptionalLanguageServer/ExecuteOptionalLanguageServer.ts'
import { withExtension } from '../ExtensionUsage/ExtensionUsage.ts'
import { getAllExtensionsWithState } from '../GetAllExtensionsWithState/GetAllExtensionsWithState.ts'
import { getRpc } from '../GetIsolatedExtensionHostWorkerRpc/GetIsolatedExtensionHostWorkerRpc.ts'
import { getRuntimeContext } from '../GetRuntimeContext/GetRuntimeContext.ts'
import { invokeUnlessRemoved } from '../InvokeUnlessRemoved/InvokeUnlessRemoved.ts'
import * as IsExtensionIsolated from '../IsExtensionIsolated/IsExtensionIsolated.ts'

interface HoverProviderContribution {
  readonly fileNames?: readonly string[]
  readonly languageId?: string
}

interface ExtensionManifest {
  readonly activation?: readonly string[]
  readonly autoDispose?: boolean
  readonly browser?: string
  readonly builtin?: boolean
  readonly disabled?: boolean
  readonly hoverProviders?: readonly HoverProviderContribution[]
  readonly id?: string
  readonly isWeb?: boolean
  readonly optionalLanguageServers?: readonly { readonly connectionId?: string; readonly id?: string; readonly languageId?: string }[]
  readonly path?: string
  readonly uri?: string
}

export interface TextDocument {
  readonly languageId: string
  readonly uri?: string
}

const contributesHoverProvider = (extension: ExtensionManifest, languageId: string, fileName?: string): boolean => {
  return (
    Array.isArray(extension.hoverProviders) &&
    extension.hoverProviders.some(
      (provider: HoverProviderContribution) =>
        provider.languageId === languageId &&
        (fileName === undefined ? provider.fileNames === undefined : Array.isArray(provider.fileNames) && provider.fileNames.includes(fileName)),
    )
  )
}

const getMatchingExtensions = async (
  extensionsState: ExtensionsState,
  textDocument: TextDocument,
  assetDir: string,
  platform: number,
  fileName: string | undefined,
): Promise<readonly ExtensionManifest[]> => {
  const extensions = await getAllExtensionsWithState(extensionsState, assetDir, platform)
  return extensions.filter(
    (extension): boolean =>
      !extension.disabled &&
      IsExtensionIsolated.isExtensionIsolated(extension) &&
      (contributesHoverProvider(extension, textDocument.languageId, fileName) ||
        contributesHoverProvider(extension, textDocument.languageId) ||
        contributesOptionalLanguageServer(extension, textDocument.languageId)),
  )
}

const executeRpcHoverProvider = async (rpc: Rpc, textDocument: TextDocument, args: readonly unknown[]): Promise<unknown> => {
  return invokeUnlessRemoved(rpc, 'ExtensionApi.executeHoverProvider', textDocument, ...args)
}

export const executeHoverProvider = async (
  extensionsState: ExtensionsState,
  textDocument: TextDocument,
  ...args: readonly unknown[]
): Promise<unknown> => {
  const { assetDir, platform } = await getRuntimeContext('', extensionsState.platform)
  const { languageId, uri } = textDocument
  const fileName = uri?.split('/').at(-1)
  const extensions = await getMatchingExtensions(extensionsState, textDocument, assetDir, platform, fileName)
  const scopedExtensions = fileName === undefined ? [] : extensions.filter((extension) => contributesHoverProvider(extension, languageId, fileName))
  for (const extension of scopedExtensions) {
    try {
      const result = await withExtension(extension, async () => {
        const rpc = await getRpc(extension, assetDir, platform)
        return executeRpcHoverProvider(rpc, textDocument, args)
      })
      if (result !== undefined) {
        return result
      }
    } catch {
      // A file-specific provider must not suppress the language's fallback hover.
    }
  }
  const fallbackExtensions = extensions.filter(
    (extension) =>
      (!scopedExtensions.includes(extension) && contributesHoverProvider(extension, languageId)) ||
      contributesOptionalLanguageServer(extension, languageId),
  )
  const results = await Promise.all(
    fallbackExtensions.map((extension) =>
      withExtension(extension, async () => {
        const rpc = await getRpc(extension, assetDir, platform)
        const optional = await executeOptionalLanguageServer(rpc, extension, 'hover', '', textDocument, args)
        if (optional.handled) {
          return optional.result
        }
        if (!scopedExtensions.includes(extension) && contributesHoverProvider(extension, languageId)) {
          return executeRpcHoverProvider(rpc, textDocument, args)
        }
        return undefined
      }),
    ),
  )
  return results[0]
}
