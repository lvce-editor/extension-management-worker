import type { DiscoveredExtension } from '../DiscoveredExtension/DiscoveredExtension.ts'
import * as ExtensionsState from '../ExtensionsState/ExtensionsState.ts'

export const getDynamicWebExtensions = (): readonly DiscoveredExtension[] => {
  return ExtensionsState.get().webExtensions
}
