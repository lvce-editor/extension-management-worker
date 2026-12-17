export interface RunningExtension extends DiscoveredExtension {
  readonly activationEvent: string
  readonly activationTime: number
  readonly error: string
  readonly icon?: string
  readonly status: string
}
import type { DiscoveredExtension } from '../DiscoveredExtension/DiscoveredExtension.ts'
import type { RuntimeStatus } from '../RuntimeStatus/RuntimeStatus.ts'
import { getIcon } from '../GetIcon/GetIcon.ts'
import * as RuntimeStatusType from '../RuntimeStatusType/RuntimeStatusType.ts'

const statusNames: Readonly<Record<number, string>> = {
  [RuntimeStatusType.Activated]: 'running',
  [RuntimeStatusType.Error]: 'error',
  [RuntimeStatusType.Terminated]: 'terminated',
}

export const getRunningExtensionsFromState = (
  extensions: readonly DiscoveredExtension[],
  runtimeStatuses: Readonly<Record<string, RuntimeStatus | undefined>>,
  assetDir: string,
  platform: number,
): readonly RunningExtension[] => {
  const runningExtensions: RunningExtension[] = []
  for (const extension of extensions) {
    const runtimeStatus = runtimeStatuses[extension.id!]
    const status = runtimeStatus && statusNames[runtimeStatus.status]
    if (!runtimeStatus || !status) {
      continue
    }
    const manifestIcon = typeof extension.icon === 'string' ? extension.icon.replace(/^\.\//, '') : undefined
    const icon = getIcon(extension, manifestIcon === undefined ? {} : { icon: manifestIcon }, assetDir, platform)
    runningExtensions.push({
      ...extension,
      activationEvent: runtimeStatus.activationEvent,
      activationTime: runtimeStatus.activationTime,
      error: runtimeStatus.error || '',
      ...(icon && { icon }),
      status,
    })
  }
  return runningExtensions.toSorted((a, b) => b.activationTime - a.activationTime)
}
