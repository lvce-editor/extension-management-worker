import type { Rpc } from '@lvce-editor/rpc'

const rpcs = Object.create(null)
const applicationRpcs = new Map<string, Map<string, Rpc>>()
const removals = new WeakMap<Rpc, PromiseWithResolvers<void>>()

const getRemoval = (rpc: Rpc): PromiseWithResolvers<void> => {
  let removal = removals.get(rpc)
  if (!removal) {
    removal = Promise.withResolvers<void>()
    removals.set(rpc, removal)
  }
  return removal
}

const handleRemoved = (rpc: Rpc | undefined): void => {
  if (rpc) {
    getRemoval(rpc).resolve()
  }
}

// Resolves once the runtime is no longer registered, for example after its extension was disabled.
// A disposed runtime never answers requests that are still pending.
export const waitForRemoval = (rpc: Rpc): Promise<void> => {
  return getRemoval(rpc).promise
}

export const get = (extensionId: string, applicationId?: string): Rpc | undefined => {
  if (applicationId !== undefined) {
    return applicationRpcs.get(applicationId)?.get(extensionId)
  }
  return rpcs[extensionId]
}

export const getAll = (applicationId?: string): readonly Rpc[] => {
  if (applicationId !== undefined) {
    return [...(applicationRpcs.get(applicationId)?.values() || [])]
  }
  return Object.values(rpcs)
}

export const getIds = (applicationId?: string): readonly string[] => {
  if (applicationId !== undefined) {
    return [...(applicationRpcs.get(applicationId)?.keys() || [])]
  }
  return Object.keys(rpcs)
}

export const set = (extensionId: string, rpc: Rpc, applicationId?: string): void => {
  if (applicationId !== undefined) {
    const entries = applicationRpcs.get(applicationId) || new Map<string, Rpc>()
    const previous = entries.get(extensionId)
    entries.set(extensionId, rpc)
    applicationRpcs.set(applicationId, entries)
    if (previous !== rpc) {
      handleRemoved(previous)
    }
    return
  }
  const previous = rpcs[extensionId]
  rpcs[extensionId] = rpc
  if (previous !== rpc) {
    handleRemoved(previous)
  }
}

export const remove = (extensionId: string, applicationId?: string): Rpc | undefined => {
  if (applicationId !== undefined) {
    const entries = applicationRpcs.get(applicationId)
    const rpc = entries?.get(extensionId)
    entries?.delete(extensionId)
    if (entries?.size === 0) {
      applicationRpcs.delete(applicationId)
    }
    handleRemoved(rpc)
    return rpc
  }
  const rpc = rpcs[extensionId]
  delete rpcs[extensionId]
  handleRemoved(rpc)
  return rpc
}

export const clear = (applicationId?: string): void => {
  if (applicationId !== undefined) {
    const removed = [...(applicationRpcs.get(applicationId)?.values() || [])]
    for (const rpc of removed) {
      handleRemoved(rpc)
    }
    applicationRpcs.delete(applicationId)
    return
  }
  for (const key of Object.keys(rpcs)) {
    handleRemoved(rpcs[key])
    delete rpcs[key]
  }
}
