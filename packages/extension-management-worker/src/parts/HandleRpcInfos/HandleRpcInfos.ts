import type { DiscoveredExtension, ExtensionRpcDeclaration } from '../DiscoveredExtension/DiscoveredExtension.ts'
import * as DeclaredRpcState from '../DeclaredRpcState/DeclaredRpcState.ts'
import * as ExtensionApplicationServices from '../ExtensionApplicationServices/ExtensionApplicationServices.ts'
import * as ExtensionHostRpcState from '../ExtensionHostRpcState/ExtensionHostRpcState.ts'
import * as GetUrlPrefix from '../GetUrlPrefix/GetUrlPrefix.ts'

interface ExtensionWithRpc {
  readonly applicationId?: string | undefined
  readonly id?: string
  readonly path?: string
  readonly rpc?: unknown
}

export const handleRpcInfos = (extension: ExtensionWithRpc | undefined, platform: number): void => {
  if (extension?.applicationId !== undefined) {
    if (Array.isArray(extension.rpc) && extension.rpc.length > 0) {
      ExtensionApplicationServices.register(extension as DiscoveredExtension, platform)
    }
    return
  }
  try {
    if (!extension) {
      return
    }
    const rpcs = extension.rpc
    if (!rpcs || !Array.isArray(rpcs)) {
      return
    }

    if (typeof extension.id === 'string') {
      DeclaredRpcState.set({
        ...extension,
        id: extension.id,
        rpc: rpcs.map((rpc) => ({ ...rpc })),
      })
    }

    const urlPrefix = GetUrlPrefix.getUrlPrefix(platform, extension.path!)
    for (const rpc of rpcs as readonly ExtensionRpcDeclaration[]) {
      if (rpc.type === 'node' || rpc.type === 'node-process') {
        continue
      }
      const resolvedRpc = { ...rpc, url: `${urlPrefix}/${rpc.url}` }
      ExtensionHostRpcState.add(resolvedRpc.id, resolvedRpc)
    }
  } catch (error) {
    console.warn(`Failed to handle extension rpcs: ${error}`)
  }
}
