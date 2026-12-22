import { RendererWorker, RpcId } from '@lvce-editor/rpc-registry'
import { extensionViewPortCommand } from '../ExtensionViewPortCommand/ExtensionViewPortCommand.ts'

const invokeAndTransfer = RendererWorker.invokeAndTransfer as (method: string, ...params: readonly unknown[]) => Promise<unknown>

export const sendMessagePortToElectron = async (port: MessagePort, initialCommand: string): Promise<void> => {
  if (initialCommand === extensionViewPortCommand) {
    await invokeAndTransfer('SendMessagePortToEmbedsWorker.sendMessagePortToEmbedsWorker', port)
    return
  }
  await RendererWorker.invokeAndTransfer('SendMessagePortToElectron.sendMessagePortToElectron', port, initialCommand, RpcId.EmbedsWorker)
}
