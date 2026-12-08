import type { Rpc } from '@lvce-editor/rpc'
import * as IsolatedExtensionHostWorkerState from '../IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'

const getItems = async (rpc: Rpc): Promise<readonly Readonly<Record<string, unknown>>[]> => {
  return rpc.invoke('ExtensionApi.getStatusBarItems')
}

const getItemsUnlessRemoved = async (rpc: Rpc): Promise<readonly Readonly<Record<string, unknown>>[]> => {
  const removed = async (): Promise<readonly Readonly<Record<string, unknown>>[]> => {
    await IsolatedExtensionHostWorkerState.waitForRemoval(rpc)
    return []
  }
  // Disabling an extension disposes its runtime, which then never answers a query that is still pending.
  return Promise.race([getItems(rpc), removed()])
}

export const getStatusBarItems = async (applicationId?: string): Promise<readonly Readonly<Record<string, unknown>>[]> => {
  const extensionIds = IsolatedExtensionHostWorkerState.getIds(applicationId)
  const results = await Promise.all(
    extensionIds.map(async (extensionId) => {
      const rpc = IsolatedExtensionHostWorkerState.get(extensionId, applicationId)
      if (!rpc) {
        return []
      }
      const items = await getItemsUnlessRemoved(rpc)
      return items.map((item) => ({ ...item, extensionId }))
    }),
  )
  return results.flat()
}

export const getStatusBarItemContextMenuItems = async (
  extensionId: string,
  providerId: string,
  applicationId?: string,
): Promise<readonly Readonly<Record<string, unknown>>[]> => {
  const rpc = IsolatedExtensionHostWorkerState.get(extensionId, applicationId)
  if (!rpc) {
    return []
  }
  try {
    const items = await rpc.invoke('ExtensionApi.getStatusBarItemContextMenuItems', providerId)
    return Array.isArray(items) ? items : []
  } catch {
    return []
  }
}
