import { beforeEach, expect, jest, test } from '@jest/globals'
import * as ExtensionsState from '../src/parts/ExtensionsState/ExtensionsState.ts'
import { getRuntimeStatus } from '../src/parts/GetRuntimeStatus/GetRuntimeStatus.ts'
import * as RuntimeStatusType from '../src/parts/RuntimeStatusType/RuntimeStatusType.ts'

beforeEach(() => {
  ExtensionsState.reset()
})

test('includes memory usage for an activated extension', async () => {
  ExtensionsState.updateRuntimeStatus('sample.extension', {
    activationEvent: 'onCommand:sample',
    status: RuntimeStatusType.Activated,
  })
  const getMemoryUsage = jest.fn<(extensionId: string) => Promise<number>>(async () => 4096)

  await expect(getRuntimeStatus('sample.extension', getMemoryUsage)).resolves.toStrictEqual(
    expect.objectContaining({
      activationEvent: 'onCommand:sample',
      memoryUsage: 4096,
      status: RuntimeStatusType.Activated,
    }),
  )
  expect(getMemoryUsage).toHaveBeenCalledWith('sample.extension')
})

test('does not measure memory for an extension that is not activated', async () => {
  ExtensionsState.updateRuntimeStatus('sample.extension', {
    status: RuntimeStatusType.Activating,
  })
  const getMemoryUsage = jest.fn<(extensionId: string) => Promise<number>>(async () => 4096)

  await expect(getRuntimeStatus('sample.extension', getMemoryUsage)).resolves.toStrictEqual(expect.objectContaining({ memoryUsage: 0 }))
  expect(getMemoryUsage).not.toHaveBeenCalled()
})

test.each([NaN, -1, 0])('normalizes invalid memory usage %s to zero', async (memoryUsage) => {
  ExtensionsState.updateRuntimeStatus('sample.extension', {
    status: RuntimeStatusType.Activated,
  })

  await expect(getRuntimeStatus('sample.extension', async () => memoryUsage)).resolves.toStrictEqual(expect.objectContaining({ memoryUsage: 0 }))
})

test('returns runtime status when memory measurement fails', async () => {
  ExtensionsState.updateRuntimeStatus('sample.extension', {
    status: RuntimeStatusType.Activated,
  })

  await expect(
    getRuntimeStatus('sample.extension', async () => {
      throw new Error('memory unavailable')
    }),
  ).resolves.toStrictEqual(expect.objectContaining({ memoryUsage: 0, status: RuntimeStatusType.Activated }))
})

test('reports uptime since activation ended for an activated extension', async () => {
  const now = jest.spyOn(performance, 'now').mockReturnValue(10_000)
  try {
    ExtensionsState.updateRuntimeStatus('sample.extension', {
      activationEndTime: 4000,
      activationEvent: 'onCommand:sample',
      status: RuntimeStatusType.Activated,
    })

    await expect(getRuntimeStatus('sample.extension', async () => 0)).resolves.toStrictEqual(expect.objectContaining({ uptime: 6000 }))
  } finally {
    now.mockRestore()
  }
})

test('reports zero uptime when the extension is not activated', async () => {
  ExtensionsState.updateRuntimeStatus('sample.extension', {
    activationEndTime: 4000,
    status: RuntimeStatusType.Activating,
  })
  const now = jest.spyOn(performance, 'now').mockReturnValue(10_000)
  try {
    await expect(getRuntimeStatus('sample.extension', async () => 0)).resolves.toStrictEqual(expect.objectContaining({ uptime: 0 }))
  } finally {
    now.mockRestore()
  }
})

test('reports zero uptime when activation end time is missing', async () => {
  ExtensionsState.updateRuntimeStatus('sample.extension', {
    status: RuntimeStatusType.Activated,
  })

  await expect(getRuntimeStatus('sample.extension', async () => 0)).resolves.toStrictEqual(expect.objectContaining({ uptime: 0 }))
})

test('uptime restarts when the extension is activated again', async () => {
  const now = jest.spyOn(performance, 'now').mockReturnValue(10_000)
  try {
    ExtensionsState.updateRuntimeStatus('sample.extension', {
      activationEndTime: 4000,
      status: RuntimeStatusType.Activated,
    })
    ExtensionsState.updateRuntimeStatus('sample.extension', {
      activationEndTime: 9500,
      status: RuntimeStatusType.Activated,
    })

    await expect(getRuntimeStatus('sample.extension', async () => 0)).resolves.toStrictEqual(expect.objectContaining({ uptime: 500 }))
  } finally {
    now.mockRestore()
  }
})
