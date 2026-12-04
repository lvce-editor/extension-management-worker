import { RendererWorker } from '@lvce-editor/rpc-registry'

export const getLanguageServerRootUri = async (): Promise<string | undefined> => {
  let workspaceUri: unknown
  try {
    workspaceUri = await RendererWorker.invoke('Workspace.getUri')
  } catch {
    try {
      workspaceUri = await RendererWorker.invoke('Workspace.getPath')
    } catch {
      return undefined
    }
  }
  return typeof workspaceUri === 'string' && workspaceUri ? workspaceUri : undefined
}
