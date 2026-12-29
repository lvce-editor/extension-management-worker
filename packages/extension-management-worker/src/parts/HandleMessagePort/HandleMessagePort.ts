import { PlainMessagePortRpc } from '@lvce-editor/rpc'
import * as CommandMapRef from '../CommandMapRef/CommandMapRef.ts'
import * as NotificationCenterWorker from '../NotificationCenterWorker/NotificationCenterWorker.ts'
import * as OutputWorker from '../OutputWorker/OutputWorker.ts'
import * as RpcId from '../RpcId/RpcId.ts'
import * as StatusBarWorker from '../StatusBarWorker/StatusBarWorker.ts'

export const handleMessagePort = async (port: MessagePort, rpcId: number): Promise<void> => {
  const rpc = await PlainMessagePortRpc.create({
    commandMap: CommandMapRef.commandMapRef,
    messagePort: port,
  })
  switch (rpcId) {
    case RpcId.NotificationCenterWorker:
      NotificationCenterWorker.set(rpc)
      break
    case RpcId.OutputWorker:
      OutputWorker.set(rpc)
      break
    case RpcId.StatusBarWorker:
      StatusBarWorker.set(rpc)
      break
    default:
      break
  }
}
