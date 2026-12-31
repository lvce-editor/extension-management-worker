/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */

import { PlatformType } from '@lvce-editor/constants'
import type { ExtensionEnablement, ExtensionEnablementData } from '../ExtensionEnablement/ExtensionEnablement.ts'
import type { ExtensionsState } from '../ExtensionsState/ExtensionsState.ts'
import * as CacheStorage from '../CacheStorage/CacheStorage.ts'
import * as DisabledExtensionsCacheKey from '../DisabledExtensionsCacheKey/DisabledExtensionsCacheKey.ts'
import * as DisabledExtensionsFileCache from '../DisabledExtensionsFileCache/DisabledExtensionsFileCache.ts'
import { getExtensionEnablementFromData } from '../ExtensionEnablement/ExtensionEnablement.ts'
import { getDisabledExtensionsJsonUri } from '../GetDisabledExtensionsJsonUri/GetDisabledExtensionsJsonUri.ts'

const getWebExtensionEnablement = async (): Promise<ExtensionEnablement> => {
  try {
    const cached = await CacheStorage.getJson<ExtensionEnablementData>(DisabledExtensionsCacheKey.disabledExtensionsCacheKey)
    return getExtensionEnablementFromData(cached)
  } catch {
    return getExtensionEnablementFromData(undefined)
  }
}

const getRemoteExtensionEnablement = async (): Promise<ExtensionEnablement> => {
  try {
    const uri = await getDisabledExtensionsJsonUri()
    return await DisabledExtensionsFileCache.get(uri)
  } catch {
    return getExtensionEnablementFromData(undefined)
  }
}

export const getExtensionEnablement = async (extensionsState: ExtensionsState, platform: number): Promise<ExtensionEnablement> => {
  if (platform === PlatformType.Test) {
    return {
      disabledIds: extensionsState.disabledIds,
      enabledIds: [],
    }
  }
  if (platform === PlatformType.Web) {
    return getWebExtensionEnablement()
  }
  if (platform === PlatformType.Remote || platform === PlatformType.Electron) {
    return getRemoteExtensionEnablement()
  }
  return getExtensionEnablementFromData(undefined)
}
