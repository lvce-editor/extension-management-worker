import * as Assert from '@lvce-editor/assert'
/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */
import { PlatformType } from '@lvce-editor/constants'
import { RendererWorker, SharedProcess } from '@lvce-editor/rpc-registry'
import type { DiscoveredExtension } from '../DiscoveredExtension/DiscoveredExtension.ts'
import type { ExtensionsState } from '../ExtensionsState/ExtensionsState.ts'
import { deduplicateExtensionsById } from '../DeduplicateExtensionsById/DeduplicateExtensionsById.ts'
import * as ExtensionsStateModule from '../ExtensionsState/ExtensionsState.ts'
import { getExtensionEnablement } from '../GetExtensionEnablement/GetExtensionEnablement.ts'
import { getExtensionsEtag } from '../GetExtensionsEtag/GetExtensionsEtag.ts'
import { getRuntimeContext } from '../GetRuntimeContext/GetRuntimeContext.ts'
import { getWebExtensions } from '../GetWebExtensions/GetWebExtensions.ts'
import { canRunOnRemote, isExtensionCompatible } from '../IsExtensionCompatible/IsExtensionCompatible.ts'
import { localizeExtensions } from '../LocalizeExtension/LocalizeExtension.ts'
import * as WorkspaceExtensionEnablementStorage from '../WorkspaceExtensionEnablementStorage/WorkspaceExtensionEnablementStorage.ts'

const withDisabledState = (
  extensions: readonly DiscoveredExtension[],
  disabledIds: readonly string[],
  enabledIds: readonly string[] = [],
): readonly DiscoveredExtension[] => {
  if (disabledIds.length === 0 && enabledIds.length === 0) {
    return extensions
  }
  const disabledIdsSet = new Set(disabledIds)
  const enabledIdsSet = new Set(enabledIds)
  return extensions.map((extension) => {
    if (disabledIdsSet.has(extension.id!)) {
      return {
        ...extension,
        disabled: true,
      }
    }
    if (enabledIdsSet.has(extension.id!) && extension.disabled === true) {
      return {
        ...extension,
        disabled: false,
      }
    }
    return extension
  })
}

const getExtensionsWithState = async (
  extensions: readonly DiscoveredExtension[],
  extensionsState: ExtensionsState,
  platform: number,
): Promise<readonly DiscoveredExtension[]> => {
  if (extensionsState.applicationId !== undefined) {
    const byId = new Map(extensions.map((extension) => [extension.id, extension]))
    return withDisabledState(byId.values().toArray(), extensionsState.disabledIds).map((extension) => ({
      ...extension,
      applicationGeneration: extensionsState.applicationGeneration,
      applicationId: extensionsState.applicationId,
    }))
  }
  if (extensions.length === 0) {
    return extensions
  }
  const { disabledIds, enabledIds } = await getExtensionEnablement(extensionsState, platform)
  const extensionsWithDisabledState = withDisabledState(extensions, disabledIds, enabledIds)
  if (platform === PlatformType.Test) {
    return extensionsWithDisabledState
  }
  const { disabledIds: workspaceDisabledIds, enabledIds: workspaceEnabledIds } =
    await WorkspaceExtensionEnablementStorage.getWorkspaceExtensionEnablementSafe()
  return withDisabledState(extensionsWithDisabledState, workspaceDisabledIds, workspaceEnabledIds)
}

const discoverSharedProcessExtensions = async (
  etag: Promise<string | undefined>,
  requestedFields: readonly string[] | undefined,
): Promise<readonly DiscoveredExtension[]> => {
  await etag
  if (requestedFields === undefined) {
    return SharedProcess.invoke('ExtensionManagement.getAllExtensions') as Promise<readonly DiscoveredExtension[]>
  }
  return SharedProcess.invoke('ExtensionManagement.getAllExtensions', requestedFields) as Promise<readonly DiscoveredExtension[]>
}

const getSharedProcessExtensions = (extensionsState: ExtensionsState, fields?: readonly string[]): Promise<readonly DiscoveredExtension[]> => {
  const current = ExtensionsStateModule.get(extensionsState.applicationId)
  const requestedFields = fields === undefined ? undefined : [...new Set([...fields, 'id', 'disabled', 'uri'])]
  const cached = current.cachedExtensions
  if (cached) {
    const cachedFields = cached.fields
    if (cachedFields === undefined || (requestedFields !== undefined && requestedFields.every((field) => cachedFields.includes(field)))) {
      return cached.extensions
    }
  }
  // Read the etag before discovery so that changes during discovery are detected later.
  const etag = getExtensionsEtag()
  const extensions = discoverSharedProcessExtensions(etag, requestedFields)
  ExtensionsStateModule.update({ cachedExtensions: { etag, extensions, fields: requestedFields } }, extensionsState.applicationId)
  void extensions.catch(() => {
    try {
      ExtensionsStateModule.clearCachedExtensions(extensionsState.applicationId, extensions)
    } catch {
      // The application may have been disposed while discovery was pending.
    }
  })
  return extensions
}

// Filter static contributions only; effective enablement must still be resolved.
type ManifestFilter = (extension: DiscoveredExtension) => boolean

const filterManifests = (extensions: readonly DiscoveredExtension[], matchesManifest: ManifestFilter | undefined): readonly DiscoveredExtension[] => {
  return matchesManifest === undefined ? extensions : extensions.filter(matchesManifest)
}

// Application overlays are deduplicated by their own state, so only the default state needs this pass.
const getUniqueCandidates = (candidates: readonly DiscoveredExtension[], extensionsState: ExtensionsState): readonly DiscoveredExtension[] => {
  return extensionsState.applicationId === undefined ? deduplicateExtensionsById(candidates) : candidates
}

const getLocalExtensionsWithState = async (
  extensionsState: ExtensionsState,
  platform: number,
  fields: readonly string[] | undefined,
  matchesManifest: ManifestFilter | undefined,
): Promise<readonly DiscoveredExtension[]> => {
  const local = await getSharedProcessExtensions(extensionsState, fields)
  const candidates = [...local, ...extensionsState.webExtensions]
  // Application overlays must be resolved before filtering duplicate ids.
  const matchingCandidates =
    extensionsState.applicationId === undefined ? getUniqueCandidates(filterManifests(candidates, matchesManifest), extensionsState) : candidates
  return getExtensionsWithState(matchingCandidates, extensionsState, platform)
}

// Extension manifests are not validated, so entries can be null.
const getBaseUri = (extension: DiscoveredExtension | null | undefined): string => {
  return extension?.uri || extension?.path || ''
}

const selectFields = (extension: DiscoveredExtension, fields: readonly string[] | undefined): DiscoveredExtension => {
  if (fields === undefined) {
    return extension
  }
  return Object.fromEntries(fields.filter((field) => Object.hasOwn(extension, field)).map((field) => [field, extension[field]]))
}

export const getAllExtensionsWithState = async (
  extensionsState: ExtensionsState,
  assetDir: string,
  platform: number,
  fields?: readonly string[],
  matchesManifest?: ManifestFilter,
) => {
  const { assetDir: resolvedAssetDir, platform: resolvedPlatform } = await getRuntimeContext(assetDir, platform)
  Assert.string(resolvedAssetDir)
  Assert.number(resolvedPlatform)
  if (fields !== undefined) {
    Assert.array(fields)
    for (const field of fields) {
      Assert.string(field)
    }
  }
  const meta = extensionsState.webExtensions
  let extensions: readonly DiscoveredExtension[]
  if (resolvedPlatform === PlatformType.Web) {
    const cache = ExtensionsStateModule.getOrCreateWebExtensionsCache(extensionsState)
    const webExtensions = await getWebExtensions(resolvedAssetDir, cache)
    const candidates = await getExtensionsWithState(
      getUniqueCandidates([...webExtensions, ...meta], extensionsState),
      extensionsState,
      resolvedPlatform,
    )
    let hasWorkspaceTransport = false
    if (candidates.some((extension) => !isExtensionCompatible(extension, resolvedPlatform) && canRunOnRemote(extension))) {
      const uri =
        extensionsState.applicationId === undefined
          ? await RendererWorker.invoke('Workspace.getUri')
          : await RendererWorker.invoke('Application.execute', extensionsState.applicationId, 'Workspace.getUri')
      if (typeof uri === 'string' && URL.canParse(uri)) {
        const scheme = new URL(uri).protocol.slice(0, -1)
        hasWorkspaceTransport = candidates.some(
          (extension) => !extension.disabled && extension.isolated === true && extension.workspaceTransport?.scheme === scheme,
        )
      }
    }
    extensions = candidates.filter((extension) => isExtensionCompatible(extension, resolvedPlatform, hasWorkspaceTransport))
  } else {
    extensions = await getLocalExtensionsWithState(extensionsState, resolvedPlatform, fields, matchesManifest)
  }
  // Web discovery must retain unrelated workspace transport extensions until
  // compatibility has been determined; application overlays are resolved above.
  extensions = filterManifests(extensions, matchesManifest)
  // Manifests are cached with their placeholders, so a different language applies to the next request.
  return localizeExtensions(extensions.map((extension) => ({ baseUri: getBaseUri(extension), manifest: selectFields(extension, fields) })))
}
