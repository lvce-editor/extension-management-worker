import type { Rpc } from '@lvce-editor/rpc'

const state: { rpc: Rpc | undefined } = { rpc: undefined }

export const set = (value: Rpc | undefined): void => {
  state.rpc = value
}

// Doesn't wait for an answer, since the output worker can be terminated at any time.
export const send = (method: string, ...params: readonly unknown[]): void => {
  state.rpc?.send(method, ...params)
}
