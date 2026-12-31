import { SharedProcess } from '@lvce-editor/rpc-registry'
import * as DisabledExtensionsFileCache from '../DisabledExtensionsFileCache/DisabledExtensionsFileCache.ts'
import { disposeExtensionRuntime } from '../DisposeExtensionRuntime/DisposeExtensionRuntime.ts'
import * as ExtensionsState from '../ExtensionsState/ExtensionsState.ts'
import { invalidateExtensionsCache } from '../InvalidateExtensionsCache/InvalidateExtensionsCache.ts'

export const uninstallExtension = async (id: string): Promise<void> => {
  const removedWebExtension = ExtensionsState.removeWebExtension(id)
  if (!removedWebExtension) {
    try {
      await SharedProcess.invoke('ExtensionManagement.uninstall', id)
    } finally {
      DisabledExtensionsFileCache.invalidate()
    }
  }
  await disposeExtensionRuntime(id)
  await invalidateExtensionsCache()
}
