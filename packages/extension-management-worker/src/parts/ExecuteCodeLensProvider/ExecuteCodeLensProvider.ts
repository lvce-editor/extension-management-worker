/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */

import type { ExtensionsState } from '../ExtensionsState/ExtensionsState.ts'
import { withExtension } from '../ExtensionUsage/ExtensionUsage.ts'
import { getAllExtensionsWithState } from '../GetAllExtensionsWithState/GetAllExtensionsWithState.ts'
import { getExtensionId, getRpc } from '../GetIsolatedExtensionHostWorkerRpc/GetIsolatedExtensionHostWorkerRpc.ts'
import { getRuntimeContext } from '../GetRuntimeContext/GetRuntimeContext.ts'
import { invokeUnlessRemoved } from '../InvokeUnlessRemoved/InvokeUnlessRemoved.ts'
import * as IsExtensionIsolated from '../IsExtensionIsolated/IsExtensionIsolated.ts'
import { languageProviderManifestFields } from '../LanguageProviderManifestFields/LanguageProviderManifestFields.ts'

interface CodeLensContribution {
  readonly fileNames: readonly string[]
  readonly id: string
  readonly languageId: string
  readonly provideCommand: string
  readonly resolveCommand?: string
}

interface Manifest {
  readonly codeLensProviders?: readonly CodeLensContribution[]
  readonly disabled?: boolean
  readonly id?: string
  readonly path?: string
  readonly uri?: string
}

export interface TextDocument {
  readonly languageId: string
  readonly text: string
  readonly uri: string
}

interface CodeLens {
  readonly action?: string
  readonly label: string
  readonly rowIndex: number
}

export interface ProvidedCodeLenses {
  readonly extensionId: string
  readonly lenses: readonly CodeLens[]
  readonly providerId: string
}

// The usage of an extension depends on all of its contributions, not only on code lenses.
const manifestFields = [...languageProviderManifestFields, 'activation', 'autoDispose', 'codeLensProviders', 'hoverProviders']

const getContributions = (extension: Manifest, { languageId, uri }: TextDocument): readonly CodeLensContribution[] => {
  if (!Array.isArray(extension.codeLensProviders)) {
    return []
  }
  const fileName = uri.split('/').at(-1)
  return extension.codeLensProviders.filter(
    (provider: CodeLensContribution) =>
      provider.languageId === languageId &&
      typeof provider.id === 'string' &&
      typeof provider.provideCommand === 'string' &&
      Array.isArray(provider.fileNames) &&
      provider.fileNames.includes(fileName ?? ''),
  )
}

const getMatchingExtensions = async (state: ExtensionsState, document: TextDocument) => {
  const { assetDir, platform } = await getRuntimeContext('', state.platform)
  const extensions = await getAllExtensionsWithState(
    state,
    assetDir,
    platform,
    manifestFields,
    (extension: Manifest) => IsExtensionIsolated.isExtensionIsolated(extension) && getContributions(extension, document).length > 0,
  )
  return { assetDir, extensions: extensions.filter((extension) => !extension.disabled), platform }
}

export const executeCodeLensProviders = async (state: ExtensionsState, document: TextDocument): Promise<readonly ProvidedCodeLenses[]> => {
  const { assetDir, extensions, platform } = await getMatchingExtensions(state, document)
  const results = await Promise.all(
    extensions.flatMap((extension) =>
      getContributions(extension, document).map(async (provider): Promise<ProvidedCodeLenses | undefined> => {
        try {
          const lenses = await withExtension(extension, async () => {
            const rpc = await getRpc(extension, assetDir, platform, `onCodeLens:${document.languageId}`)
            return invokeUnlessRemoved(rpc, 'ExtensionApi.executeCommand', provider.provideCommand, document)
          })
          return Array.isArray(lenses) ? { extensionId: getExtensionId(extension), lenses, providerId: provider.id } : undefined
        } catch {
          return undefined
        }
      }),
    ),
  )
  return results.filter((result) => result !== undefined)
}

export const resolveCodeLens = async (
  state: ExtensionsState,
  document: TextDocument,
  extensionId: string,
  providerId: string,
  action: string,
): Promise<unknown> => {
  const { assetDir, extensions, platform } = await getMatchingExtensions(state, document)
  const extension = extensions.find((candidate) => getExtensionId(candidate) === extensionId)
  if (!extension) {
    return undefined
  }
  const provider = getContributions(extension, document).find((candidate) => candidate.id === providerId)
  if (typeof provider?.resolveCommand !== 'string') {
    return undefined
  }
  const { resolveCommand } = provider
  return withExtension(extension, async () => {
    const rpc = await getRpc(extension, assetDir, platform, `onCodeLens:${document.languageId}`)
    return invokeUnlessRemoved(rpc, 'ExtensionApi.executeCommand', resolveCommand, document, action)
  })
}
