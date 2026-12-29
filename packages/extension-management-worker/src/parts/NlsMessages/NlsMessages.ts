import * as FileSystem from '../FileSystem/FileSystem.ts'
import * as Logger from '../Logger/Logger.ts'

export type NlsMessages = Readonly<Record<string, unknown>>

const emptyMessages: NlsMessages = {}

const cache = new Map<string, Promise<NlsMessages>>()

const isNotFoundError = (error: unknown): boolean => {
  return (error as { readonly code?: unknown } | undefined)?.code === 'ENOENT' || String(error).includes('ENOENT')
}

const readMessages = async (uri: string): Promise<unknown> => {
  if (uri.startsWith('file://')) {
    return FileSystem.readJson(uri)
  }
  const response = await fetch(uri)
  if (response.status === 404) {
    return emptyMessages
  }
  if (!response.ok) {
    throw new Error(response.statusText || String(response.status))
  }
  return response.json()
}

// A broken nls file must never prevent the extension, or any other extension, from loading.
const loadMessages = async (uri: string): Promise<NlsMessages> => {
  try {
    const messages = await readMessages(uri)
    if (typeof messages !== 'object' || messages === null || Array.isArray(messages)) {
      throw new TypeError('expected a JSON object')
    }
    return messages as NlsMessages
  } catch (error) {
    if (!isNotFoundError(error)) {
      Logger.warn(`[extension-management-worker] Failed to load nls file ${uri}: ${error}`)
    }
    return emptyMessages
  }
}

export const getMessages = (uri: string): Promise<NlsMessages> => {
  const cached = cache.get(uri)
  if (cached) {
    return cached
  }
  const messages = loadMessages(uri)
  cache.set(uri, messages)
  return messages
}

export const clear = (): void => {
  cache.clear()
}
