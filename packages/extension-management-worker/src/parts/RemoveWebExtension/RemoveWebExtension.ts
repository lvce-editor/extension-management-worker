import { resetExtensionActivation } from '../ActivateByEvent/ActivateByEvent.ts'
import * as DeclaredRpcState from '../DeclaredRpcState/DeclaredRpcState.ts'
import { disposeExtensionRuntime } from '../DisposeExtensionRuntime/DisposeExtensionRuntime.ts'
import * as ExtensionHostRpcState from '../ExtensionHostRpcState/ExtensionHostRpcState.ts'
import * as ExtensionsState from '../ExtensionsState/ExtensionsState.ts'
import { getExtensionId } from '../GetIsolatedExtensionHostWorkerRpc/GetIsolatedExtensionHostWorkerRpc.ts'
import { cancelPendingRpc } from '../GetOrCreateIsolatedExtensionHostWorker/GetOrCreateIsolatedExtensionHostWorker.ts'
import { invalidateExtensionsCache } from '../InvalidateExtensionsCache/InvalidateExtensionsCache.ts'
import * as RemovedWebExtensions from '../RemovedWebExtensions/RemovedWebExtensions.ts'
import * as StatusBarHandleChange from '../StatusBarHandleChange/StatusBarHandleChange.ts'

// Extensions are matched by uri because the id is optional in the manifest.
export const removeWebExtension = async (uri: string): Promise<boolean> => {
  const removed = ExtensionsState.removeWebExtensionsByUri(uri)
  if (removed.length === 0) {
    return false
  }
  RemovedWebExtensions.add(uri)
  const [extension] = removed
  const extensionId = getExtensionId(extension)
  cancelPendingRpc(extensionId)
  try {
    await disposeExtensionRuntime(extensionId)
  } finally {
    resetExtensionActivation(extensionId)
    ExtensionsState.resetExtensionRuntimeState(extensionId)
    DeclaredRpcState.remove(extensionId)
    const rpcs = Array.isArray(extension.rpc) ? extension.rpc : []
    for (const rpc of rpcs) {
      ExtensionHostRpcState.remove(rpc.id)
    }
    await invalidateExtensionsCache()
    if (Array.isArray(extension.statusBarItems) && extension.statusBarItems.length > 0) {
      await StatusBarHandleChange.handleChange(extensionId)
    }
  }
  return true
}
