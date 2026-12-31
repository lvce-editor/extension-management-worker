import type { Rpc } from '@lvce-editor/rpc'
import { get as getRpc, RendererWorker, RpcId } from '@lvce-editor/rpc-registry'

const command = 'PlatformPaths.getDisabledExtensionsJsonUri'

// Providers run on every keystroke. The location is fixed per renderer
// connection. DisabledExtensionsFileCache keeps the content of the file.
const uris = new WeakMap<Rpc, Promise<string>>()

export const getDisabledExtensionsJsonUri = (): Promise<string> => {
  const rpc = getRpc(RpcId.RendererWorker) as Rpc | undefined
  if (!rpc) {
    return RendererWorker.invoke('WebView.compatSharedProcessInvoke', command) as Promise<string>
  }
  const cached = uris.get(rpc)
  if (cached) {
    return cached
  }
  const pending = Promise.try(() => rpc.invoke('WebView.compatSharedProcessInvoke', command) as Promise<string>)
  uris.set(rpc, pending)
  const forget = (): void => {
    if (uris.get(rpc) === pending) {
      uris.delete(rpc)
    }
  }
  void pending
    .then((uri) => {
      if (typeof uri !== 'string' || uri === '') {
        forget()
      }
    })
    .catch(forget)
  return pending
}
