import { RendererWorker } from '@lvce-editor/rpc-registry'
import type { RuntimeStatus } from '../RuntimeStatus/RuntimeStatus.ts'
import * as ExtensionsState from '../ExtensionsState/ExtensionsState.ts'
import * as RuntimeStatusType from '../RuntimeStatusType/RuntimeStatusType.ts'

const emptyStatus: RuntimeStatus = {
  activationEndTime: 0,
  activationEvent: '',
  activationStartTime: 0,
  activationTime: 0,
  id: '',
  importEndTime: 0,
  importStartTime: 0,
  importTime: 0,
  status: RuntimeStatusType.None,
}

type GetMemoryUsage = (extensionId: string) => Promise<number>

const getMemoryUsage = (extensionId: string): Promise<number> => {
  return RendererWorker.invoke('LaunchIsolatedExtensionHostWorker.getMemoryUsage', extensionId)
}

const getMemoryUsageSafe = async (extensionId: string, get: GetMemoryUsage): Promise<number> => {
  try {
    const memoryUsage = await get(extensionId)
    return Number.isFinite(memoryUsage) && memoryUsage > 0 ? memoryUsage : 0
  } catch {
    return 0
  }
}

// activationEndTime and performance.now() both come from this worker, so the duration is computed here.
// The time is read before awaiting memory usage so uptime matches the status snapshot.
const getUptime = (status: RuntimeStatus, now: number): number => {
  if (status.status !== RuntimeStatusType.Activated || status.activationEndTime <= 0) {
    return 0
  }
  const uptime = now - status.activationEndTime
  return Number.isFinite(uptime) && uptime > 0 ? uptime : 0
}

export const getRuntimeStatus = async (extensionId: string, get: GetMemoryUsage = getMemoryUsage): Promise<RuntimeStatus> => {
  const status = ExtensionsState.getRuntimeStatus(extensionId) || emptyStatus
  const uptime = getUptime(status, performance.now())
  const memoryUsage = status.status === RuntimeStatusType.Activated ? await getMemoryUsageSafe(extensionId, get) : 0
  return {
    ...status,
    memoryUsage,
    uptime,
  }
}
