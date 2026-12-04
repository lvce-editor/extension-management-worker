import * as Assert from '@lvce-editor/assert'
import { RendererWorker } from '@lvce-editor/rpc-registry'
import type { ExtensionRpcDeclaration } from '../DiscoveredExtension/DiscoveredExtension.ts'
import * as ExtensionHostSubWorkerUrl from '../ExtensionHostSubWorkerUrl/ExtensionHostSubWorkerUrl.ts'
import * as RendererWorkerIpcParentType from '../RendererWorkerIpcParentType/RendererWorkerIpcParentType.ts'

/**
@deprecated use createWebViewWorkerRpc2 which passes the worker url as a parameter
*/
export const createWebViewWorkerRpc = async (
  rpcInfo: Pick<ExtensionRpcDeclaration, 'contentSecurityPolicy' | 'name' | 'traceId' | 'url'>,
  port: MessagePort,
): Promise<void> => {
  Assert.object(rpcInfo)
  Assert.object(port)
  // TODO this function is called from the iframe worker to create a direct
  // connection between a webview/iframe and it's webworker. For this to work
  // the iframe worker creates a messagechannel and sends one messageport to the webview
  // and the other messageport to the webworker. This enables direct communication via
  // the two message ports

  // TODO have a way so that the worker already includes the webview api and the extension
  // host sub-worker doesn't need to import the other file
  await RendererWorker.invokeAndTransfer('IpcParent.create', {
    method: RendererWorkerIpcParentType.ModuleWorkerAndWorkaroundForChromeDevtoolsBug,
    name: rpcInfo.name,
    port,
    raw: true,
    url: ExtensionHostSubWorkerUrl.extensionHostSubWorkerUrl,
  })
}
