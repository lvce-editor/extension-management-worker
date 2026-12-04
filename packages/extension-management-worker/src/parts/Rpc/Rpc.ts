import { RendererWorker } from '@lvce-editor/rpc-registry'

export const invoke = <T = unknown>(method: string, ...params: readonly unknown[]): Promise<T> => {
  return RendererWorker.invoke(method, ...params)
}

export const invokeAndTransfer = <T = unknown>(method: string, ...params: readonly unknown[]): Promise<T> => {
  return RendererWorker.invokeAndTransfer(method, ...params)
}
