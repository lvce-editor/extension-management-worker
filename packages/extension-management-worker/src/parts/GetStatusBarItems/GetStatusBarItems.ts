import type { Rpc } from '@lvce-editor/rpc'
import * as IsolatedExtensionHostWorkerState from '../IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'

const getItems = async (rpc: Rpc): Promise<readonly Readonly<Record<string, unknown>>[]> => {
  return rpc.invoke('ExtensionApi.getStatusBarItems')
}

export const getStatusBarItems = async (applicationId?: string): Promise<readonly Readonly<Record<string, unknown>>[]> => {
  const extensionIds = IsolatedExtensionHostWorkerState.getIds(applicationId)
  const results = await Promise.all(
    extensionIds.map(async (extensionId) => {
      const rpc = IsolatedExtensionHostWorkerState.get(extensionId, applicationId)
      if (!rpc) {
        return []
      }
      try {
        const items = await getItems(rpc)
        return items.map((item) => ({ ...item, extensionId }))
      } catch (error) {
        // Disabling an extension disposes its runtime, which can reject a query that is still pending.
        if (IsolatedExtensionHostWorkerState.get(extensionId, applicationId) !== rpc) {
          return []
        }
        throw error
      }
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
