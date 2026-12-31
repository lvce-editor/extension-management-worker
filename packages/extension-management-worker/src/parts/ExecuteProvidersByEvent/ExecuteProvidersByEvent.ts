/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */

import type { ExtensionsState } from '../ExtensionsState/ExtensionsState.ts'
import { withExtension } from '../ExtensionUsage/ExtensionUsage.ts'
import { getAllExtensionsWithState } from '../GetAllExtensionsWithState/GetAllExtensionsWithState.ts'
import { getRpc } from '../GetIsolatedExtensionHostWorkerRpc/GetIsolatedExtensionHostWorkerRpc.ts'
import { getRuntimeContext } from '../GetRuntimeContext/GetRuntimeContext.ts'
import * as IsExtensionIsolated from '../IsExtensionIsolated/IsExtensionIsolated.ts'

interface ExtensionManifest {
  readonly activation?: readonly string[]
  readonly disabled?: boolean
  readonly id?: string
  readonly isolated?: boolean
}

const contributesEvent = (extension: ExtensionManifest, event: string): boolean => {
  return IsExtensionIsolated.isExtensionIsolated(extension) && Array.isArray(extension.activation) && extension.activation.includes(event)
}

const matchesEvent = (extension: ExtensionManifest, event: string): boolean => !extension.disabled && contributesEvent(extension, event)

export const executeProvidersByEvent = async (
  extensionsState: ExtensionsState,
  event: string,
  method: string,
  ...params: readonly unknown[]
): Promise<readonly unknown[]> => {
  const { assetDir, platform } = await getRuntimeContext('', extensionsState.platform)
  const extensions = await getAllExtensionsWithState(extensionsState, assetDir, platform, undefined, (extension) =>
    contributesEvent(extension, event),
  )
  const matchingExtensions = extensions.filter((extension) => matchesEvent(extension, event))
  return Promise.all(
    matchingExtensions.map((extension) =>
      withExtension(extension, async () => {
        const rpc = await getRpc(extension, assetDir, platform)
        return rpc.invoke(method, ...params)
      }),
    ),
  )
}
