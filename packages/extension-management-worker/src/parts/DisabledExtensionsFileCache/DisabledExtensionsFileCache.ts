/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */

import type { Rpc } from '@lvce-editor/rpc'
import { FileSystemWorker, get as getRpc, RpcId } from '@lvce-editor/rpc-registry'
import type { ExtensionEnablement } from '../ExtensionEnablement/ExtensionEnablement.ts'
import { getExtensionEnablementFromData } from '../ExtensionEnablement/ExtensionEnablement.ts'

interface FileRead {
  readonly promise: Promise<ExtensionEnablement>
  settled: boolean
}

interface FileWatch {
  readonly id: string
  ready: boolean
  readonly startTime: number
}

interface CacheState {
  retryTime: number
  readonly rpc: Rpc
  readonly uri: string
  value: FileRead | undefined
  watch: FileWatch | undefined
}

interface WatchTarget {
  readonly childNames: readonly string[]
  // Set when the folder of the file does not exist yet.
  readonly missingUri: string
  readonly roots: readonly string[]
}

const fileScheme = 'file://'

// Starting a watch can launch the file watcher process. Lookups meanwhile share
// one read, which is dropped once the watch is ready or this time has passed.
const maxStartDuration = 2000
const retryDelay = 10_000

// Watches belong to a renderer connection, so a new connection starts over.
const states = new WeakMap<Rpc, CacheState>()
const statesByWatchId = new Map<string, CacheState>()

const getParentUri = (uri: string): string => {
  return uri.slice(0, uri.lastIndexOf('/'))
}

const getName = (uri: string): string => {
  return decodeURIComponent(uri.slice(uri.lastIndexOf('/') + 1))
}

const getWatchTarget = async (uri: string): Promise<WatchTarget> => {
  const folderUri = getParentUri(uri)
  if (await FileSystemWorker.exists(folderUri)) {
    // The parent reports when the folder is deleted or replaced, which would
    // otherwise silently end the watch.
    return {
      childNames: [getName(uri), getName(folderUri)],
      missingUri: '',
      roots: [folderUri, getParentUri(folderUri)],
    }
  }
  let missingUri = folderUri
  let parentUri = getParentUri(missingUri)
  while (parentUri.length > fileScheme.length) {
    if (await FileSystemWorker.exists(parentUri)) {
      return { childNames: [getName(missingUri)], missingUri, roots: [parentUri] }
    }
    missingUri = parentUri
    parentUri = getParentUri(missingUri)
  }
  throw new Error('No folder to watch')
}

const disposeWatch = async (state: CacheState, watch: FileWatch): Promise<void> => {
  try {
    await state.rpc.invoke('FileWatcher.disposeExtension', watch.id)
  } catch {
    // The connection may be closed, which also ends the watch.
  }
}

const stopWatch = (state: CacheState, watch: FileWatch): void => {
  statesByWatchId.delete(watch.id)
  if (state.watch === watch) {
    state.watch = undefined
    state.value = undefined
  }
  void disposeWatch(state, watch)
}

const startWatch = async (state: CacheState): Promise<void> => {
  const watch: FileWatch = { id: crypto.randomUUID(), ready: false, startTime: Date.now() }
  state.watch = watch
  statesByWatchId.set(watch.id, state)
  try {
    const { childNames, missingUri, roots } = await getWatchTarget(state.uri)
    await state.rpc.invoke('FileWatcher.watchExtension', watch.id, { childNames, depth: 0, exclude: [], roots })
    if (missingUri && (await FileSystemWorker.exists(missingUri))) {
      throw new Error('Folder was created before the watch was ready')
    }
  } catch {
    state.retryTime = Date.now() + retryDelay
    stopWatch(state, watch)
    return
  }
  if (state.watch !== watch) {
    // Stopped by an event while starting, when there was nothing to dispose yet.
    void disposeWatch(state, watch)
    return
  }
  watch.ready = true
  // Changes made before the watch was ready were not reported.
  state.value = undefined
}

const read = async (uri: string): Promise<ExtensionEnablement> => {
  const exists = await FileSystemWorker.exists(uri)
  if (!exists) {
    return getExtensionEnablementFromData(undefined)
  }
  const content = await FileSystemWorker.readFile(uri)
  return getExtensionEnablementFromData(JSON.parse(content))
}

const getState = (rpc: Rpc, uri: string): CacheState => {
  const existing = states.get(rpc)
  if (existing) {
    return existing
  }
  const state: CacheState = { retryTime: 0, rpc, uri, value: undefined, watch: undefined }
  states.set(rpc, state)
  return state
}

const isWatched = (watch: FileWatch | undefined): boolean => {
  return watch !== undefined && (watch.ready || Date.now() - watch.startTime < maxStartDuration)
}

const readShared = async (state: CacheState): Promise<ExtensionEnablement> => {
  const value: FileRead = { promise: read(state.uri), settled: false }
  state.value = value
  try {
    return await value.promise
  } catch (error) {
    if (state.value === value) {
      state.value = undefined
    }
    throw error
  } finally {
    value.settled = true
  }
}

export const get = async (uri: string): Promise<ExtensionEnablement> => {
  const rpc = getRpc(RpcId.RendererWorker) as Rpc | undefined
  if (!rpc || !uri.startsWith(`${fileScheme}/`)) {
    return read(uri)
  }
  const state = getState(rpc, uri)
  if (!state.watch && Date.now() >= state.retryTime) {
    void startWatch(state)
  }
  // Without a watch, only lookups at the same time share a read.
  if (state.value && (!state.value.settled || isWatched(state.watch))) {
    return state.value.promise
  }
  return readShared(state)
}

export const invalidate = (): void => {
  const rpc = getRpc(RpcId.RendererWorker) as Rpc | undefined
  const state = rpc && states.get(rpc)
  if (state) {
    state.value = undefined
  }
}

const isFileChange = (event: unknown, uri: string): boolean => {
  return typeof event === 'object' && event !== null && 'uri' in event && event.uri === uri && 'eventName' in event && event.eventName !== 'error'
}

export const handleWatchEvent = (id: string, event: unknown): void => {
  const state = statesByWatchId.get(id)
  if (!state) {
    return
  }
  state.value = undefined
  if (state.watch && !isFileChange(event, state.uri)) {
    // A folder changed or the watcher failed. The next lookup starts a new watch.
    stopWatch(state, state.watch)
  }
}
