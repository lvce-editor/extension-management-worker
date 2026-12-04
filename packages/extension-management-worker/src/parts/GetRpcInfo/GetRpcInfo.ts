import type { ExtensionRpcDeclaration } from '../DiscoveredExtension/DiscoveredExtension.ts'
import * as ExtensionHostRpcState from '../ExtensionHostRpcState/ExtensionHostRpcState.ts'

export const getRpcInfo = (rpcId: string): ExtensionRpcDeclaration => {
  const info = ExtensionHostRpcState.get(rpcId)
  if (!info) {
    throw new Error(`Rpc not found ${rpcId}`)
  }
  return info
}
