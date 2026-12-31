import type { DiscoveredExtension } from '../DiscoveredExtension/DiscoveredExtension.ts'
import * as ExtensionsState from '../ExtensionsState/ExtensionsState.ts'
import { invalidateExtensionsCache } from '../InvalidateExtensionsCache/InvalidateExtensionsCache.ts'
import * as RemovedWebExtensions from '../RemovedWebExtensions/RemovedWebExtensions.ts'
import * as StatusBarHandleChange from '../StatusBarHandleChange/StatusBarHandleChange.ts'

const hasStatusBarItems = (extension: DiscoveredExtension): boolean => {
  return Array.isArray(extension.statusBarItems) && extension.statusBarItems.length > 0
}

export const addExtension = async (extension: DiscoveredExtension): Promise<DiscoveredExtension> => {
  if (extension.uri !== undefined) {
    RemovedWebExtensions.remove(extension.uri)
  }
  ExtensionsState.addExtension(extension)
  ExtensionsState.clearCachedExtensions()
  await invalidateExtensionsCache()
  if (hasStatusBarItems(extension)) {
    await StatusBarHandleChange.handleChange(extension.id || extension.path || '')
  }
  return extension
}
