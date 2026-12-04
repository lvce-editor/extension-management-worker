import { RendererWorker } from '@lvce-editor/rpc-registry'

export const readJson = <T = unknown>(url: string): Promise<T> => {
  return RendererWorker.invoke('FileSystem.readJson', url)
}

export const statWithMetadata = (url: string): Promise<{ readonly mtimeMs?: number; readonly size?: number } | undefined> => {
  return RendererWorker.invoke('FileSystem.statWithMetadata', url)
}
