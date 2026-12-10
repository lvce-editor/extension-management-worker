import { SharedProcess } from '@lvce-editor/rpc-registry'

// Cheap stat-based fingerprint of all extension folders, maintained by the shared process.
export const getExtensionsEtag = async (): Promise<string | undefined> => {
  try {
    const etag = await SharedProcess.invoke('ExtensionManagement.getExtensionsEtag')
    return typeof etag === 'string' ? etag : undefined
  } catch {
    // Older shared processes do not expose an extensions etag.
    return undefined
  }
}
