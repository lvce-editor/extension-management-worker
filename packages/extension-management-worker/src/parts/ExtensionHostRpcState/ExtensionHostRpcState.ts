import type { ExtensionRpcDeclaration } from '../DiscoveredExtension/DiscoveredExtension.ts'
const rpcs: Record<string, ExtensionRpcDeclaration | undefined> = Object.create(null)

export const add = (id: string, rpc: ExtensionRpcDeclaration) => {
  rpcs[id] = rpc
}

export const get = (id: string) => {
  return rpcs[id]
}

export const remove = (id: string): void => {
  delete rpcs[id]
}
