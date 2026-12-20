import type { Rpc } from '@lvce-editor/rpc'
import { get as getRpc, RendererWorker, RpcId } from '@lvce-editor/rpc-registry'

const isMissingUri = (uri: unknown): boolean => {
  return typeof uri !== 'string' || uri.length === 0
}

const getUncachedDisabledExtensionsJsonUri = (invoke: (method: string, ...params: readonly unknown[]) => Promise<unknown>): Promise<string> => {
  return invoke('WebView.compatSharedProcessInvoke', 'PlatformPaths.getDisabledExtensionsJsonUri') as Promise<string>
}

// The disabled extensions file location is fixed for a renderer connection.
// Extension providers run on every keystroke, so resolving it once avoids a
// shared process round trip for each provider call. The file itself is still
// read each time, so enablement changes remain visible immediately. Weak
// ownership isolates replacement connections and releases disposed ones.
const disabledExtensionsJsonUris = new WeakMap<Rpc, Promise<string>>()

export const getDisabledExtensionsJsonUri = (): Promise<string> => {
  const rpc = getRpc(RpcId.RendererWorker) as Rpc | undefined
  if (!rpc) {
    return getUncachedDisabledExtensionsJsonUri((method, ...params) => RendererWorker.invoke(method, ...params))
  }
  const cached = disabledExtensionsJsonUris.get(rpc)
  if (cached) {
    return cached
  }
  const pending = Promise.try(() => getUncachedDisabledExtensionsJsonUri((method, ...params) => rpc.invoke(method, ...params)))
  disabledExtensionsJsonUris.set(rpc, pending)
  const forget = (): void => {
    if (disabledExtensionsJsonUris.get(rpc) === pending) {
      disabledExtensionsJsonUris.delete(rpc)
    }
  }
  void pending
    .then((uri) => {
      if (isMissingUri(uri)) {
        forget()
      }
    })
    .catch(forget)
  return pending
}
