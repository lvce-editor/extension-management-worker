import type { DisposableMockRpc } from '@lvce-editor/rpc-registry'
import { afterEach, expect, test } from '@jest/globals'
import { RendererWorker, RpcId } from '@lvce-editor/rpc-registry'
import { sendMessagePortToElectron } from '../src/parts/SendMessagePortToElectron/SendMessagePortToElectron.ts'

const state: { rendererWorker: DisposableMockRpc | undefined } = {
  rendererWorker: undefined,
}

afterEach(() => {
  state.rendererWorker?.[Symbol.dispose]()
  state.rendererWorker = undefined
})

test('forwards the message port and initial command to the renderer worker', async () => {
  const invocations: unknown[] = []
  state.rendererWorker = RendererWorker.registerMockRpc({
    'SendMessagePortToElectron.sendMessagePortToElectron'(port: MessagePort, initialCommand: string, ipcId: number): void {
      invocations.push(port, initialCommand, ipcId)
    },
  })
  const channel = new MessageChannel()

  await sendMessagePortToElectron(channel.port1, 'HandleMessagePort.handleMessagePort')

  expect(invocations).toStrictEqual([channel.port1, 'HandleMessagePort.handleMessagePort', RpcId.EmbedsWorker])
  channel.port2.close()
})

test('connects extension web contents views to the embeds worker', async () => {
  const invocations: unknown[] = []
  state.rendererWorker = RendererWorker.registerMockRpc({
    'SendMessagePortToEmbedsWorker.sendMessagePortToEmbedsWorker'(...args: readonly unknown[]): void {
      invocations.push(...args)
    },
  })
  const channel = new MessageChannel()

  await sendMessagePortToElectron(channel.port1, 'HandleMessagePortForEmbedsProcess.handleMessagePortForEmbedsProcess')

  expect(invocations).toStrictEqual([channel.port1])
  channel.port2.close()
})
