import * as RendererWorker from '../Rpc/Rpc.ts'

const preferenceKey = 'extensions.autoDisposeDelay'

// Long enough to close one file and open the next one without restarting the extension.
export const defaultAutoDisposeDelay = 30_000

// Larger values overflow setTimeout and would fire immediately.
const maximumDelay = 2 ** 31 - 1

export const getAutoDisposeDelay = async (applicationId?: string): Promise<number> => {
  try {
    const value: unknown =
      applicationId === undefined
        ? await RendererWorker.invoke('Preferences.get', preferenceKey)
        : await RendererWorker.invoke('Application.execute', applicationId, 'Preferences.get', preferenceKey)
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      return defaultAutoDisposeDelay
    }
    return Math.min(value, maximumDelay)
  } catch {
    return defaultAutoDisposeDelay
  }
}
