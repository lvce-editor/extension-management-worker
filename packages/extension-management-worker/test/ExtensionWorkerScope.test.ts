import { afterEach, beforeEach, expect, jest, test } from '@jest/globals'
import { RendererWorker, type DisposableMockRpc } from '@lvce-editor/rpc-registry'
import { createExtensionWorkerScope } from '../src/parts/ExtensionWorkerScope/ExtensionWorkerScope.ts'

const state: { renderer?: DisposableMockRpc } = {}
const ports: MessagePort[] = []
const launch = jest.fn(async (..._args: readonly unknown[]) => {})
const terminate = jest.fn(async (_id: string) => {})

beforeEach(() => {
  launch.mockReset()
  terminate.mockReset()
  state.renderer = RendererWorker.registerMockRpc({
    'LaunchIsolatedExtensionHostWorker.disposeIsolatedExtensionHostWorker': terminate,
    'LaunchIsolatedExtensionHostWorker.launchIsolatedExtensionHostWorker': launch,
  })
})

afterEach(() => {
  for (const port of ports) port.close()
  ports.length = 0
  state.renderer?.[Symbol.dispose]()
})

const createPort = (): MessagePort => {
  const { port1, port2 } = new MessageChannel()
  ports.push(port1, port2)
  return port1
}

test('a disposed rpc worker is terminated without disposing the extension', async () => {
  const scope = createExtensionWorkerScope('sample')
  const first = await scope.commandMap['Extensions.createWebViewWorkerRpc2']({ name: 'First', url: '/first.js' }, createPort())
  const second = await scope.commandMap['Extensions.createWebViewWorkerRpc2']({ name: 'Second', url: '/second.js' }, createPort())
  expect(first).toBe(launch.mock.calls[0][1])
  expect(second).toBe(launch.mock.calls[1][1])
  expect(first).not.toBe(second)

  await scope.commandMap['Extensions.disposeWebViewWorkerRpc'](first)
  await scope.commandMap['Extensions.disposeWebViewWorkerRpc'](first)
  expect(terminate.mock.calls).toStrictEqual([[first]])

  await scope.dispose()
  expect(terminate.mock.calls).toStrictEqual([[first], [second]])
})

test('an extension cannot dispose workers it did not launch', async () => {
  const sample = createExtensionWorkerScope('sample')
  const other = createExtensionWorkerScope('other')
  const otherId = await other.commandMap['Extensions.createWebViewWorkerRpc2']({ url: '/other.js' }, createPort())

  await sample.commandMap['Extensions.disposeWebViewWorkerRpc'](otherId)
  await sample.commandMap['Extensions.disposeWebViewWorkerRpc'](undefined)
  await sample.commandMap['Extensions.disposeWebViewWorkerRpc'](1)
  expect(terminate).not.toHaveBeenCalled()

  await other.dispose()
  expect(terminate.mock.calls).toStrictEqual([[otherId]])
})
