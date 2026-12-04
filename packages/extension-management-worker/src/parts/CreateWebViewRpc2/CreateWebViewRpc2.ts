import type { ExtensionRpcDeclaration } from '../DiscoveredExtension/DiscoveredExtension.ts'
import { getContentSecurityPolicy } from '../GetContentSecurityPolicy/GetContentSecurityPolicy.ts'
import * as RendererWorkerIpcParentType from '../RendererWorkerIpcParentType/RendererWorkerIpcParentType.ts'
import * as ParentRpc from '../Rpc/Rpc.ts'

export const createWebViewWorkerRpc2 = async (
  rpcInfo: Pick<ExtensionRpcDeclaration, 'contentSecurityPolicy' | 'name' | 'traceId' | 'url'>,
  port: MessagePort,
): Promise<void> => {
  // TODO this function is called from the iframe worker to create a direct
  // connection between a webview/iframe and it's webworker. For this to work
  // the iframe worker creates a messagechannel and sends one messageport to the webview
  // and the other messageport to the webworker. This enables direct communication via
  // the two message ports

  // TODO have a way so that the worker already includes the webview api and the extension
  // host sub-worker doesn't need to import the other file
  if (rpcInfo.contentSecurityPolicy) {
    const pathName = new URL(rpcInfo.url, 'http://localhost').pathname
    const contentSecurityPolicy = getContentSecurityPolicy(rpcInfo.contentSecurityPolicy, rpcInfo.url)
    await ParentRpc.invoke('ExtensionHostWorkerContentSecurityPolicy.set', pathName, contentSecurityPolicy)
  }
  await ParentRpc.invokeAndTransfer('IpcParent.create', {
    method: RendererWorkerIpcParentType.ModuleWorkerAndWorkaroundForChromeDevtoolsBug,
    name: rpcInfo.name,
    port,
    raw: true,
    ...(rpcInfo.traceId && { traceId: rpcInfo.traceId }),
    url: rpcInfo.url,
  })
}
