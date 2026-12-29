/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */

import type { ExtensionsState } from '../ExtensionsState/ExtensionsState.ts'
import { getAllExtensionsWithState } from '../GetAllExtensionsWithState/GetAllExtensionsWithState.ts'
import { getRpc } from '../GetIsolatedExtensionHostWorkerRpc/GetIsolatedExtensionHostWorkerRpc.ts'
import { getRuntimeContext } from '../GetRuntimeContext/GetRuntimeContext.ts'
import * as IsExtensionIsolated from '../IsExtensionIsolated/IsExtensionIsolated.ts'
import { languageProviderManifestFields } from '../LanguageProviderManifestFields/LanguageProviderManifestFields.ts'

interface FileRenameProviderContribution {
  readonly extensions?: readonly string[]
  readonly id?: string
}

interface ExtensionManifest {
  readonly browser?: string
  readonly builtin?: boolean
  readonly disabled?: boolean
  readonly fileRenameProviders?: readonly FileRenameProviderContribution[]
  readonly id?: string
  readonly isWeb?: boolean
  readonly path?: string
  readonly uri?: string
}

export interface FileRename {
  readonly isFolder: boolean
  readonly newUri: string
  readonly oldUri: string
}

export interface TextDocument {
  readonly text: string
  readonly uri: string
}

const manifestFields = [...languageProviderManifestFields, 'fileRenameProviders']

const handlesFile = (provider: FileRenameProviderContribution, file: FileRename): boolean => {
  // The names of the files inside a folder are not known here.
  return file.isFolder || (Array.isArray(provider.extensions) && provider.extensions.some((extension: string) => file.oldUri.endsWith(extension)))
}

const getMatchingProviderIds = (extension: ExtensionManifest, files: readonly FileRename[]): readonly string[] => {
  const providers: readonly FileRenameProviderContribution[] = extension.fileRenameProviders || []
  return providers
    .filter((provider) => files.some((file) => handlesFile(provider, file)))
    .map((provider) => provider.id)
    .filter((id) => typeof id === 'string')
}

/**
Asks extensions for the edits that belong to a file rename, for example updated import paths.
A failing provider must not prevent the rename or the edits of other providers.
*/
export const executeFileRenameProviders = async (
  extensionsState: ExtensionsState,
  files: readonly FileRename[],
  textDocuments: readonly TextDocument[],
): Promise<readonly unknown[]> => {
  const { assetDir, platform } = await getRuntimeContext('', extensionsState.platform)
  const matches = (extension: ExtensionManifest): boolean =>
    IsExtensionIsolated.isExtensionIsolated(extension) && getMatchingProviderIds(extension, files).length > 0
  const extensions: readonly ExtensionManifest[] = await getAllExtensionsWithState(extensionsState, assetDir, platform, manifestFields, matches)
  const executeProviders = async (extension: ExtensionManifest): Promise<readonly unknown[]> => {
    try {
      const rpc = await getRpc(extension, assetDir, platform)
      const results = await Promise.all(
        getMatchingProviderIds(extension, files).map((id) => rpc.invoke('ExtensionApi.executeFileRenameProvider', id, files, textDocuments)),
      )
      return results.flat()
    } catch (error) {
      console.warn(`Failed to execute file rename provider of extension ${extension.id}: ${error}`)
      return []
    }
  }
  const results = await Promise.all(extensions.filter((extension) => !extension.disabled).map(executeProviders))
  return results.flat()
}
