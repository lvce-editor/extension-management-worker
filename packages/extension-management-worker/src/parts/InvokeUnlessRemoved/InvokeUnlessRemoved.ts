/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */
import type { Rpc } from '@lvce-editor/rpc'
import * as IsolatedExtensionHostWorkerState from '../IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'

type Reject = (error: Error) => void

const pendingRejects = new WeakMap<Rpc, Set<Reject>>()

const rejectOnRemoval = async (rpc: Rpc, rejects: ReadonlySet<Reject>): Promise<void> => {
  await IsolatedExtensionHostWorkerState.waitForRemoval(rpc)
  pendingRejects.delete(rpc)
  for (const reject of rejects) {
    reject(new Error('The extension was stopped before it answered'))
  }
}

// Waits for the removal only once per runtime. Waiting once per request would
// keep every response in memory until the extension is stopped.
const getRejects = (rpc: Rpc): Set<Reject> => {
  const existing = pendingRejects.get(rpc)
  if (existing) {
    return existing
  }
  const rejects = new Set<Reject>()
  pendingRejects.set(rpc, rejects)
  void rejectOnRemoval(rpc, rejects)
  return rejects
}

// A disposed runtime never answers requests that are still pending.
export const invokeUnlessRemoved = async (rpc: Rpc, method: string, ...params: readonly unknown[]): Promise<unknown> => {
  const rejects = getRejects(rpc)
  const { promise, reject } = Promise.withResolvers<never>()
  rejects.add(reject)
  try {
    return await Promise.race([rpc.invoke(method, ...params), promise])
  } finally {
    rejects.delete(reject)
  }
}
