import type { Rpc } from '@lvce-editor/rpc'
import type { DisposableMockRpc } from '@lvce-editor/rpc-registry'
import { afterEach, beforeEach, expect, jest, test } from '@jest/globals'
import { RendererWorker } from '@lvce-editor/rpc-registry'
import { executeCodeLensProviders, resolveCodeLens } from '../src/parts/ExecuteCodeLensProvider/ExecuteCodeLensProvider.ts'
import { executeHoverProvider } from '../src/parts/ExecuteHoverProvider/ExecuteHoverProvider.ts'
import * as ExtensionsState from '../src/parts/ExtensionsState/ExtensionsState.ts'
import * as ExtensionUsage from '../src/parts/ExtensionUsage/ExtensionUsage.ts'
import { defaultAutoDisposeDelay } from '../src/parts/GetAutoDisposeDelay/GetAutoDisposeDelay.ts'
import * as IsolatedExtensionHostWorkerState from '../src/parts/IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'

const id = 'test.version-lens'
const json = { languageId: 'json', uri: 'file:///workspace/package.json' }
const otherJson = { languageId: 'json', uri: 'file:///workspace/tsconfig.json' }
const providers = {
  codeLensProviders: [{ fileNames: ['package.json'], id: 'lens', languageId: 'json', provideCommand: 'provide', resolveCommand: 'resolve' }],
  hoverProviders: [{ fileNames: ['package.json'], id: 'hover', languageId: 'json' }],
}
const manifest = {
  activation: ['onHover:json', 'onCodeLens:json'],
  autoDispose: true,
  id,
  isolated: true,
  ...providers,
}

const state: {
  delay: unknown
  rendererWorker: DisposableMockRpc | undefined
} = {
  delay: 1000,
  rendererWorker: undefined,
}

interface TestRpc extends Rpc {
  readonly dispose: jest.Mock<() => Promise<void>>
  readonly invoke: jest.Mock<(...args: readonly unknown[]) => Promise<unknown>>
}

const createRpc = (invoke: (...args: readonly unknown[]) => Promise<unknown> = async (): Promise<unknown> => []): TestRpc => {
  return {
    dispose: jest.fn(async (): Promise<void> => {}),
    invoke: jest.fn(invoke),
    invokeAndTransfer: async (): Promise<void> => {},
    send: (): void => {},
  }
}

const setDocuments = (documents: readonly ExtensionUsage.OpenDocument[], applicationId?: string): void => {
  ExtensionUsage.handleOpenDocumentsChanged(ExtensionsState.get(applicationId), documents)
}

const isRunning = (applicationId?: string): boolean => {
  return IsolatedExtensionHostWorkerState.get(id, applicationId) !== undefined
}

const request = async (): Promise<void> => {
  await ExtensionUsage.withExtension(manifest, async () => {})
}

const getDisposedWorkers = (): readonly unknown[] => {
  return state
    .rendererWorker!.invocations.filter(([method]) => method === 'LaunchIsolatedExtensionHostWorker.disposeIsolatedExtensionHostWorker')
    .map(([, disposed]) => disposed)
}

beforeEach(() => {
  jest.useFakeTimers()
  state.delay = 1000
  state.rendererWorker = RendererWorker.registerMockRpc({
    'Application.execute'(_applicationId: string, method: string) {
      return method === 'Preferences.get' ? state.delay : undefined
    },
    'LaunchIsolatedExtensionHostWorker.disposeIsolatedExtensionHostWorker'() {},
    'Layout.getAssetDir'() {
      return '/assets'
    },
    'Layout.handleExtensionsChanged'() {},
    'Preferences.get'() {
      if (state.delay instanceof Error) {
        throw state.delay
      }
      return state.delay
    },
  })
  ExtensionsState.reset()
  ExtensionsState.update({ platform: 1, webExtensions: [manifest] })
})

afterEach(() => {
  ExtensionUsage.reset()
  IsolatedExtensionHostWorkerState.clear()
  for (const applicationId of ExtensionsState.getApplicationIds()) {
    IsolatedExtensionHostWorkerState.clear(applicationId)
    ExtensionsState.removeApplication(applicationId)
  }
  ExtensionsState.reset()
  state.rendererWorker?.[Symbol.dispose]()
  state.rendererWorker = undefined
  jest.useRealTimers()
})

test('stops an extension after its last document was closed and the delay passed', async () => {
  const rpc = createRpc()
  IsolatedExtensionHostWorkerState.set(id, rpc)
  setDocuments([json])
  await request()
  await jest.advanceTimersByTimeAsync(10_000)
  expect(isRunning()).toBe(true)

  setDocuments([])
  await jest.advanceTimersByTimeAsync(999)
  expect(isRunning()).toBe(true)
  await jest.advanceTimersByTimeAsync(1)
  expect(isRunning()).toBe(false)
  expect(rpc.dispose).toHaveBeenCalledTimes(1)
  expect(getDisposedWorkers()).toStrictEqual([id])
  await jest.advanceTimersByTimeAsync(1)
  expect(state.rendererWorker!.invocations).toContainEqual(['Layout.handleExtensionsChanged'])
})

test('resets the runtime status of a stopped extension', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  ExtensionsState.updateRuntimeStatus(id, { status: 3 })
  setDocuments([])
  await request()
  await jest.advanceTimersByTimeAsync(1000)
  expect(ExtensionsState.getRuntimeStatus(id)).toBeUndefined()
})

test('a document opened before the delay passed keeps the extension running', async () => {
  const rpc = createRpc()
  IsolatedExtensionHostWorkerState.set(id, rpc)
  setDocuments([json])
  await request()
  setDocuments([])
  await jest.advanceTimersByTimeAsync(10)
  setDocuments([json])
  await jest.advanceTimersByTimeAsync(10_000)
  expect(IsolatedExtensionHostWorkerState.get(id)).toBe(rpc)
})

test('closing again starts a new delay', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([json])
  await request()
  setDocuments([])
  await jest.advanceTimersByTimeAsync(900)
  setDocuments([json])
  setDocuments([])
  await jest.advanceTimersByTimeAsync(900)
  expect(isRunning()).toBe(true)
  await jest.advanceTimersByTimeAsync(100)
  expect(isRunning()).toBe(false)
})

test('unrelated document changes do not extend the delay', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([])
  await request()
  await jest.advanceTimersByTimeAsync(600)
  setDocuments([otherJson])
  await jest.advanceTimersByTimeAsync(400)
  expect(isRunning()).toBe(false)
})

test('one of two matching documents keeps the extension running', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  const second = { ...json, uri: 'file:///workspace/packages/a/package.json' }
  setDocuments([json, second])
  await request()
  setDocuments([second])
  await jest.advanceTimersByTimeAsync(10_000)
  expect(isRunning()).toBe(true)
  setDocuments([])
  await jest.advanceTimersByTimeAsync(1000)
  expect(isRunning()).toBe(false)
})

test('the same file opened in two editors is reported twice and needs both to close', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([json, json])
  await request()
  setDocuments([json])
  await jest.advanceTimersByTimeAsync(10_000)
  expect(isRunning()).toBe(true)
  setDocuments([])
  await jest.advanceTimersByTimeAsync(1000)
  expect(isRunning()).toBe(false)
})

test('changing the language of the document releases the extension', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([json])
  await request()
  setDocuments([{ ...json, languageId: 'plaintext' }])
  await jest.advanceTimersByTimeAsync(1000)
  expect(isRunning()).toBe(false)
})

test('a running request keeps the extension running after its document was closed', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([json])
  const { promise, resolve } = Promise.withResolvers<string>()
  const pending = ExtensionUsage.withExtension(manifest, () => promise)
  setDocuments([])
  await jest.advanceTimersByTimeAsync(10_000)
  expect(isRunning()).toBe(true)
  resolve('result')
  await expect(pending).resolves.toBe('result')
  await jest.advanceTimersByTimeAsync(999)
  expect(isRunning()).toBe(true)
  await jest.advanceTimersByTimeAsync(1)
  expect(isRunning()).toBe(false)
})

test('every overlapping request has to finish', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([])
  const first = Promise.withResolvers<undefined>()
  const second = Promise.withResolvers<undefined>()
  const requests = [ExtensionUsage.withExtension(manifest, () => first.promise), ExtensionUsage.withExtension(manifest, () => second.promise)]
  first.resolve(undefined)
  await jest.advanceTimersByTimeAsync(10_000)
  expect(isRunning()).toBe(true)
  second.resolve(undefined)
  await Promise.all(requests)
  await jest.advanceTimersByTimeAsync(1000)
  expect(isRunning()).toBe(false)
})

test('a failed request releases the extension', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([])
  await expect(ExtensionUsage.withExtension(manifest, () => Promise.reject(new Error('oops')))).rejects.toThrow('oops')
  await jest.advanceTimersByTimeAsync(1000)
  expect(isRunning()).toBe(false)
})

test('a failed activation leaves nothing to dispose', async () => {
  setDocuments([])
  await expect(ExtensionUsage.withExtension(manifest, () => Promise.reject(new Error('Failed to activate')))).rejects.toThrow('Failed to activate')
  await jest.advanceTimersByTimeAsync(10_000)
  expect(getDisposedWorkers()).toStrictEqual([])
  expect(jest.getTimerCount()).toBe(0)
})

test('a request just before the delay passes cancels the disposal', async () => {
  const rpc = createRpc()
  IsolatedExtensionHostWorkerState.set(id, rpc)
  setDocuments([])
  await request()
  await jest.advanceTimersByTimeAsync(999)
  const { promise, resolve } = Promise.withResolvers<undefined>()
  const pending = ExtensionUsage.withExtension(manifest, () => promise)
  await jest.advanceTimersByTimeAsync(5000)
  expect(IsolatedExtensionHostWorkerState.get(id)).toBe(rpc)
  resolve(undefined)
  await pending
  await jest.advanceTimersByTimeAsync(1000)
  expect(isRunning()).toBe(false)
})

test('a document opened while the delay setting is read cancels the disposal', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([])
  state.delay = 0
  const pending = request()
  await pending
  setDocuments([json])
  await jest.advanceTimersByTimeAsync(10_000)
  expect(isRunning()).toBe(true)
})

test('an old delay does not stop a replacement worker', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([])
  await request()
  await jest.advanceTimersByTimeAsync(900)
  // For example disabled and enabled again.
  IsolatedExtensionHostWorkerState.remove(id)
  const replacement = createRpc()
  IsolatedExtensionHostWorkerState.set(id, replacement)
  await jest.advanceTimersByTimeAsync(100)
  expect(IsolatedExtensionHostWorkerState.get(id)).toBe(replacement)
  // The replacement is unused as well, but gets its own full delay.
  await jest.advanceTimersByTimeAsync(999)
  expect(IsolatedExtensionHostWorkerState.get(id)).toBe(replacement)
  await jest.advanceTimersByTimeAsync(1)
  expect(isRunning()).toBe(false)
  expect(replacement.dispose).toHaveBeenCalledTimes(1)
})

test('an extension that was disabled during the delay is not disposed again', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([])
  await request()
  IsolatedExtensionHostWorkerState.remove(id)
  await jest.advanceTimersByTimeAsync(10_000)
  expect(getDisposedWorkers()).toStrictEqual([])
  expect(jest.getTimerCount()).toBe(0)
})

test('a request during the disposal does not get the old runtime', async () => {
  const { promise, resolve } = Promise.withResolvers<undefined>()
  const rpc: Rpc = { ...createRpc(), dispose: () => promise }
  IsolatedExtensionHostWorkerState.set(id, rpc)
  setDocuments([])
  await request()
  await jest.advanceTimersByTimeAsync(1000)
  const seen = await ExtensionUsage.withExtension(manifest, async () => IsolatedExtensionHostWorkerState.get(id))
  expect(seen).toBeUndefined()

  // A worker started during the disposal survives the end of the disposal.
  setDocuments([json])
  const replacement = createRpc()
  IsolatedExtensionHostWorkerState.set(id, replacement)
  ExtensionUsage.handleActivated(manifest)
  resolve(undefined)
  await jest.advanceTimersByTimeAsync(10_000)
  expect(IsolatedExtensionHostWorkerState.get(id)).toBe(replacement)
})

test('a failing disposal still unregisters the runtime', async () => {
  const rpc = createRpc()
  rpc.dispose.mockRejectedValue(new Error('Failed to dispose'))
  IsolatedExtensionHostWorkerState.set(id, rpc)
  setDocuments([])
  await request()
  await jest.advanceTimersByTimeAsync(1000)
  expect(isRunning()).toBe(false)
  expect(getDisposedWorkers()).toStrictEqual([id])
})

test('an extension that was activated without a request is stopped when it is not needed', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([otherJson])
  ExtensionUsage.handleActivated(manifest)
  await jest.advanceTimersByTimeAsync(1000)
  expect(isRunning()).toBe(false)
})

test('keeps extensions running when no editor reported its documents', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  await request()
  await jest.advanceTimersByTimeAsync(1_000_000)
  expect(isRunning()).toBe(true)
})

test.each([
  ['without autoDispose', { ...manifest, autoDispose: undefined }],
  ['with a truthy autoDispose', { ...manifest, autoDispose: 'true' }],
  ['with a view activation', { ...manifest, activation: ['onHover:json', 'onView:test'] }],
  ['with a language activation', { ...manifest, activation: ['onLanguage:json'] }],
  ['with a startup activation', { ...manifest, activation: ['onStartupFinished'] }],
  ['with an invalid activation', { ...manifest, activation: [null] }],
  ['without activation', { ...manifest, activation: [] }],
])('never stops an extension %s', async (_name: string, extension: Readonly<ExtensionUsage.UsageManifest>) => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([])
  ExtensionUsage.handleActivated(extension)
  await ExtensionUsage.withExtension(extension, async () => {})
  await jest.advanceTimersByTimeAsync(1_000_000)
  expect(isRunning()).toBe(true)
})

test.each([undefined, null, 'soon', -1, NaN, new Error('unavailable')])('uses the default delay for %s', async (delay) => {
  state.delay = delay
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([])
  await request()
  await jest.advanceTimersByTimeAsync(defaultAutoDisposeDelay - 1)
  expect(isRunning()).toBe(true)
  await jest.advanceTimersByTimeAsync(1)
  expect(isRunning()).toBe(false)
})

test('a delay that is too large for a timer does not fire immediately', async () => {
  state.delay = Number.MAX_SAFE_INTEGER
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([])
  await request()
  await jest.advanceTimersByTimeAsync(1_000_000)
  expect(isRunning()).toBe(true)
})

test('ignores invalid documents and rejects invalid messages', async () => {
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([null, {}, { languageId: 'json' }, { uri: json.uri }] as unknown as readonly ExtensionUsage.OpenDocument[])
  await request()
  expect(() => setDocuments('invalid' as unknown as readonly ExtensionUsage.OpenDocument[])).toThrow('Expected documents to be an array')
  await jest.advanceTimersByTimeAsync(1000)
  expect(isRunning()).toBe(false)
})

test('applications do not affect each other', async () => {
  ExtensionsState.createApplication('a', 1, [])
  ExtensionsState.createApplication('b', 1, [])
  const [first, second] = ['a', 'b'].map((applicationId) => {
    const { applicationGeneration } = ExtensionsState.get(applicationId)
    IsolatedExtensionHostWorkerState.set(id, createRpc(), applicationId)
    setDocuments([json], applicationId)
    return { ...manifest, applicationGeneration, applicationId }
  })
  IsolatedExtensionHostWorkerState.set(id, createRpc())
  setDocuments([json])
  await request()
  await ExtensionUsage.withExtension(first, async () => {})
  await ExtensionUsage.withExtension(second, async () => {})

  setDocuments([], 'a')
  await jest.advanceTimersByTimeAsync(1000)
  expect([isRunning('a'), isRunning('b'), isRunning()]).toStrictEqual([false, true, true])
  expect(getDisposedWorkers()).toStrictEqual([JSON.stringify(['a', first.applicationGeneration, id])])
})

test('a disposed application has no pending disposals', async () => {
  ExtensionsState.createApplication('a', 1, [])
  const application = ExtensionsState.get('a')
  IsolatedExtensionHostWorkerState.set(id, createRpc(), 'a')
  setDocuments([], 'a')
  await ExtensionUsage.withExtension({ ...manifest, applicationGeneration: application.applicationGeneration, applicationId: 'a' }, async () => {})
  await jest.advanceTimersByTimeAsync(0)
  expect(jest.getTimerCount()).toBe(1)
  ExtensionUsage.disposeApplication(application)
  expect(jest.getTimerCount()).toBe(0)
})

test('code lens, resolve and hover requests keep the extension running until they are answered', async () => {
  const responses: PromiseWithResolvers<unknown>[] = []
  const rpc = createRpc(() => {
    const response = Promise.withResolvers<unknown>()
    responses.push(response)
    return response.promise
  })
  IsolatedExtensionHostWorkerState.set(id, rpc)
  setDocuments([])
  const document = { ...json, text: '{}' }
  const extensions = ExtensionsState.get()
  const requests = [
    (): Promise<unknown> => executeCodeLensProviders(extensions, document),
    (): Promise<unknown> => resolveCodeLens(extensions, document, id, 'lens', 'action'),
    (): Promise<unknown> => executeHoverProvider(extensions, document, 0),
  ]
  for (const [index, execute] of requests.entries()) {
    const pending = execute()
    await jest.advanceTimersByTimeAsync(10_000)
    expect(IsolatedExtensionHostWorkerState.get(id)).toBe(rpc)
    expect(responses).toHaveLength(index + 1)
    responses[index].resolve([])
    await pending
  }
  await jest.advanceTimersByTimeAsync(1000)
  expect(isRunning()).toBe(false)
})

test('a request that is interrupted by disabling the extension does not keep a later runtime alive', async () => {
  IsolatedExtensionHostWorkerState.set(
    id,
    createRpc(() => Promise.withResolvers<unknown>().promise),
  )
  setDocuments([])
  const pending = executeCodeLensProviders(ExtensionsState.get(), { ...json, text: '{}' })
  await jest.advanceTimersByTimeAsync(10)
  IsolatedExtensionHostWorkerState.remove(id)
  await expect(pending).resolves.toStrictEqual([])

  IsolatedExtensionHostWorkerState.set(id, createRpc())
  await request()
  await jest.advanceTimersByTimeAsync(1000)
  expect(isRunning()).toBe(false)
})
