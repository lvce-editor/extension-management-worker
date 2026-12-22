import { afterEach, expect, test } from '@jest/globals'
import * as GetStatusBarItems from '../src/parts/GetStatusBarItems/GetStatusBarItems.ts'
import * as IsolatedExtensionHostWorkerState from '../src/parts/IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'

afterEach(() => {
  IsolatedExtensionHostWorkerState.clear()
})

test('getStatusBarItems should collect items from isolated extension workers', async () => {
  IsolatedExtensionHostWorkerState.set('extension-1', {
    invoke: async (method: string) => {
      expect(method).toBe('ExtensionApi.getStatusBarItems')
      return [
        {
          name: 'one',
          text: 'One',
        },
      ]
    },
  } as unknown as Parameters<typeof IsolatedExtensionHostWorkerState.set>[1])
  IsolatedExtensionHostWorkerState.set('extension-2', {
    invoke: async (method: string) => {
      expect(method).toBe('ExtensionApi.getStatusBarItems')
      return [
        {
          name: 'two',
          text: 'Two',
        },
      ]
    },
  } as unknown as Parameters<typeof IsolatedExtensionHostWorkerState.set>[1])

  await expect(GetStatusBarItems.getStatusBarItems()).resolves.toStrictEqual([
    {
      extensionId: 'extension-1',
      name: 'one',
      text: 'One',
    },
    {
      extensionId: 'extension-2',
      name: 'two',
      text: 'Two',
    },
  ])
})

test('getStatusBarItems skips a runtime that is disposed while its query is pending', async () => {
  IsolatedExtensionHostWorkerState.set('extension-1', {
    invoke: async () => [{ name: 'one', text: 'One' }],
  } as unknown as Parameters<typeof IsolatedExtensionHostWorkerState.set>[1])
  IsolatedExtensionHostWorkerState.set('extension-2', {
    // A disposed worker never responds.
    invoke: async () => new Promise(() => {}),
  } as unknown as Parameters<typeof IsolatedExtensionHostWorkerState.set>[1])

  const result = GetStatusBarItems.getStatusBarItems()
  IsolatedExtensionHostWorkerState.remove('extension-2')

  await expect(result).resolves.toStrictEqual([{ extensionId: 'extension-1', name: 'one', text: 'One' }])
})

test('getStatusBarItems skips a runtime that is replaced while its query is pending', async () => {
  IsolatedExtensionHostWorkerState.set('extension-1', {
    invoke: async () => new Promise(() => {}),
  } as unknown as Parameters<typeof IsolatedExtensionHostWorkerState.set>[1])

  const result = GetStatusBarItems.getStatusBarItems()
  IsolatedExtensionHostWorkerState.set('extension-1', {
    invoke: async () => [{ name: 'new', text: 'New' }],
  } as unknown as Parameters<typeof IsolatedExtensionHostWorkerState.set>[1])

  await expect(result).resolves.toStrictEqual([])
})

test('getStatusBarItems reports errors from a runtime that is still registered', async () => {
  IsolatedExtensionHostWorkerState.set('extension-1', {
    invoke: async () => {
      throw new Error('provider failed')
    },
  } as unknown as Parameters<typeof IsolatedExtensionHostWorkerState.set>[1])

  await expect(GetStatusBarItems.getStatusBarItems()).rejects.toThrow('provider failed')
})

test('getStatusBarItemContextMenuItems queries the matching isolated extension worker', async () => {
  IsolatedExtensionHostWorkerState.set('extension-1', {
    invoke: async (method: string, providerId: string) => {
      expect(method).toBe('ExtensionApi.getStatusBarItemContextMenuItems')
      expect(providerId).toBe('git.checkout')
      return [{ args: ['main'], command: 'git.checkout', id: 'switch-main', label: 'Switch to main branch' }]
    },
  } as unknown as Parameters<typeof IsolatedExtensionHostWorkerState.set>[1])
  IsolatedExtensionHostWorkerState.set('extension-2', {
    invoke: async () => {
      throw new Error('disposed')
    },
  } as unknown as Parameters<typeof IsolatedExtensionHostWorkerState.set>[1])

  await expect(GetStatusBarItems.getStatusBarItemContextMenuItems('extension-1', 'git.checkout')).resolves.toStrictEqual([
    { args: ['main'], command: 'git.checkout', id: 'switch-main', label: 'Switch to main branch' },
  ])

  IsolatedExtensionHostWorkerState.remove('extension-1')
  await expect(GetStatusBarItems.getStatusBarItemContextMenuItems('extension-1', 'git.checkout')).resolves.toStrictEqual([])
})
