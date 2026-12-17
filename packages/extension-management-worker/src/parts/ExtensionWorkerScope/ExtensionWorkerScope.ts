import type { ExtensionRpcDeclaration } from '../DiscoveredExtension/DiscoveredExtension.ts'
/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */
import * as ExtensionHostSubWorkerUrl from '../ExtensionHostSubWorkerUrl/ExtensionHostSubWorkerUrl.ts'
import { getContentSecurityPolicy } from '../GetContentSecurityPolicy/GetContentSecurityPolicy.ts'
import * as RendererWorker from '../Rpc/Rpc.ts'

export const createExtensionWorkerScope = (extensionId: string) => {
  type WorkerInfo = Pick<ExtensionRpcDeclaration, 'contentSecurityPolicy' | 'name' | 'traceId' | 'url'>
  const children = new Set<string>()
  let disposed = false

  const createWorker = async (info: WorkerInfo, port: MessagePort, legacy = false): Promise<string> => {
    if (disposed) throw new Error('Extension worker scope is disposed')
    // Each launch has its own identity, including across replacement runtimes.
    const id = JSON.stringify([extensionId, 'child', crypto.randomUUID()])
    children.add(id)
    const url = legacy ? ExtensionHostSubWorkerUrl.extensionHostSubWorkerUrl : info.url
    try {
      const policy = info.contentSecurityPolicy ? getContentSecurityPolicy(info.contentSecurityPolicy, url) : ''
      await RendererWorker.invokeAndTransfer(
        'LaunchIsolatedExtensionHostWorker.launchIsolatedExtensionHostWorker',
        port,
        id,
        url,
        info.name || '',
        policy,
      )
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- disposed is set by dispose() while the launch is pending; TypeScript keeps the narrowing from before the await
      if (disposed) throw new Error('Extension worker scope was disposed during launch')
    } catch (error) {
      children.delete(id)
      await RendererWorker.invoke('LaunchIsolatedExtensionHostWorker.disposeIsolatedExtensionHostWorker', id)
      throw error
    }
    // The extension passes this id back when it disposes the rpc, so the worker
    // doesn't stay alive (or listed) until the whole extension is disposed.
    return id
  }

  const disposeWorker = async (id: unknown): Promise<void> => {
    // Only workers launched by this extension can be disposed.
    if (typeof id !== 'string' || !children.delete(id)) return
    await RendererWorker.invoke('LaunchIsolatedExtensionHostWorker.disposeIsolatedExtensionHostWorker', id)
  }

  const dispose = async (): Promise<void> => {
    disposed = true
    const retiring = [...children]
    children.clear()
    const results = await Promise.allSettled(
      retiring.map((id) => Promise.try(() => RendererWorker.invoke('LaunchIsolatedExtensionHostWorker.disposeIsolatedExtensionHostWorker', id))),
    )
    const errors = results.filter((result) => result.status === 'rejected').map((result) => result.reason)
    if (errors.length > 0) throw new AggregateError(errors, 'Failed to dispose extension workers')
  }

  return {
    commandMap: {
      'Extensions.createWebViewWorkerRpc': (info: WorkerInfo, port: MessagePort) => createWorker(info, port, true),
      'Extensions.createWebViewWorkerRpc2': (info: WorkerInfo, port: MessagePort) => createWorker(info, port),
      'Extensions.disposeWebViewWorkerRpc': (id: unknown) => disposeWorker(id),
    },
    dispose,
  }
}
