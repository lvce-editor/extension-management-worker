import type { DiscoveredExtension } from '../DiscoveredExtension/DiscoveredExtension.ts'
/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */
import type { RuntimeStatus } from '../RuntimeStatus/RuntimeStatus.ts'
import * as NlsMessages from '../NlsMessages/NlsMessages.ts'
import * as RuntimeStatusType from '../RuntimeStatusType/RuntimeStatusType.ts'

export interface ExtensionsState {
  readonly activatedExtensions: Readonly<Record<string, Promise<void>>>
  readonly applicationGeneration?: number | undefined
  readonly applicationId?: string | undefined
  readonly cachedActivationEvents: Readonly<Record<string, Promise<void>>>
  readonly cachedExtensions:
    | {
        readonly etag?: Promise<string | undefined>
        readonly extensions: Promise<readonly DiscoveredExtension[]>
        readonly fields: readonly string[] | undefined
      }
    | undefined
  readonly disabledIds: readonly string[]
  readonly platform: number
  readonly runtimeStatuses: Readonly<Record<string, RuntimeStatus>>
  readonly webExtensions: readonly DiscoveredExtension[]
}

const createInitialState = (): ExtensionsState => {
  return {
    activatedExtensions: Object.create(null),
    cachedActivationEvents: Object.create(null),
    cachedExtensions: undefined,
    disabledIds: [],
    platform: 0,
    runtimeStatuses: Object.create(null),
    webExtensions: [],
  }
}

const createEmptyRuntimeStatus = (id: string): RuntimeStatus => {
  return {
    activationEndTime: 0,
    activationEvent: '',
    activationStartTime: 0,
    activationTime: 0,
    id,
    importEndTime: 0,
    importStartTime: 0,
    importTime: 0,
    status: RuntimeStatusType.None,
  }
}

const state = {
  extensionsState: createInitialState(),
  nextApplicationGeneration: 0,
}

const applications = new Map<string, ExtensionsState>()
const webExtensionsCaches = new WeakMap<object, Map<string, Promise<readonly DiscoveredExtension[]>>>()

const transferWebExtensionsCache = (current: ExtensionsState, next: ExtensionsState): void => {
  const cache = webExtensionsCaches.get(current)
  if (cache) {
    webExtensionsCaches.set(next, cache)
  }
}

export const createApplication = (applicationId: string, platform: number, webExtensions: readonly DiscoveredExtension[]): void => {
  if (!applicationId || applications.has(applicationId)) {
    throw new Error(`Invalid or duplicate extension application: ${applicationId}`)
  }
  applications.set(applicationId, {
    ...createInitialState(),
    applicationGeneration: ++state.nextApplicationGeneration,
    applicationId,
    platform,
    webExtensions: [...webExtensions],
  })
}

export const removeApplication = (applicationId: string): void => {
  applications.delete(applicationId)
}

export const isCurrentApplication = (application: Pick<ExtensionsState, 'applicationId' | 'applicationGeneration'>): boolean => {
  if (application.applicationId === undefined) {
    return true
  }
  const current = applications.get(application.applicationId)
  return current !== undefined && current.applicationGeneration === application.applicationGeneration
}

export const assertCurrentApplication = (application: Pick<ExtensionsState, 'applicationId' | 'applicationGeneration'>): void => {
  if (!isCurrentApplication(application)) {
    throw new Error(`Stale extension application: ${application.applicationId}`)
  }
}

export const get = (applicationId?: string): ExtensionsState => {
  if (applicationId !== undefined) {
    const application = applications.get(applicationId)
    if (!application) {
      throw new Error(`Extension application not found: ${applicationId}`)
    }
    return application
  }
  return state.extensionsState
}

export const set = (newState: ExtensionsState): void => {
  if (newState.applicationId !== undefined) {
    const currentState = get(newState.applicationId)
    if (newState.applicationGeneration !== currentState.applicationGeneration) {
      throw new Error(`Stale extension application state: ${newState.applicationId}`)
    }
    transferWebExtensionsCache(currentState, newState)
    applications.set(newState.applicationId, newState)
    return
  }
  transferWebExtensionsCache(state.extensionsState, newState)
  state.extensionsState = newState
}

export const update = (newState: Partial<Omit<ExtensionsState, 'applicationId' | 'applicationGeneration'>>, applicationId?: string): void => {
  if (Object.hasOwn(newState, 'applicationId') || Object.hasOwn(newState, 'applicationGeneration')) {
    throw new Error('Cannot change extension application identity')
  }
  const current = get(applicationId)
  set({
    ...current,
    ...newState,
  })
}

export const reset = (): void => {
  state.extensionsState = createInitialState()
}

export const setPlatform = (platform: number, applicationId?: string): void => {
  update({ platform }, applicationId)
}

export const hasWebExtensionUri = (uri: string, applicationId?: string): boolean => {
  return get(applicationId).webExtensions.some((extension) => extension.uri === uri)
}

export const setWebExtensions = (webExtensions: readonly DiscoveredExtension[], applicationId?: string): void => {
  update({ webExtensions }, applicationId)
}

export const addExtension = (extension: DiscoveredExtension, applicationId?: string): void => {
  update(
    {
      webExtensions: [...get(applicationId).webExtensions, extension],
    },
    applicationId,
  )
}

export const removeWebExtension = (id: string, applicationId?: string): boolean => {
  const currentState = get(applicationId)
  const webExtensions = currentState.webExtensions.filter((extension) => extension.id !== id)
  if (webExtensions.length === currentState.webExtensions.length) {
    return false
  }
  update(
    {
      cachedExtensions: undefined,
      webExtensions,
    },
    applicationId,
  )
  return true
}

export const removeWebExtensionsByUri = (uri: string, applicationId?: string): readonly DiscoveredExtension[] => {
  const currentState = get(applicationId)
  const removed = currentState.webExtensions.filter((extension) => extension.uri === uri)
  if (removed.length > 0) {
    update(
      {
        cachedExtensions: undefined,
        webExtensions: currentState.webExtensions.filter((extension) => extension.uri !== uri),
      },
      applicationId,
    )
  }
  return removed
}

export const clearCachedExtensions = (applicationId?: string, expected?: Promise<readonly DiscoveredExtension[]>): void => {
  const current = get(applicationId)
  if (expected !== undefined && current.cachedExtensions?.extensions !== expected) {
    return
  }
  NlsMessages.clear()
  update({ cachedExtensions: undefined }, applicationId)
}

export const getCachedExtensionsEtags = (): readonly Promise<string | undefined>[] => {
  const etags: Promise<string | undefined>[] = []
  for (const extensionsState of [state.extensionsState, ...applications.values()]) {
    const etag = extensionsState.cachedExtensions?.etag
    if (etag) {
      etags.push(etag)
    }
  }
  return etags
}

export const clearAllCachedExtensions = (): void => {
  clearCachedExtensions()
  for (const applicationId of applications.keys()) {
    clearCachedExtensions(applicationId)
  }
}

export const getOrCreateWebExtensionsCache = (extensionsState: ExtensionsState): Map<string, Promise<readonly DiscoveredExtension[]>> => {
  const existing = webExtensionsCaches.get(extensionsState)
  if (existing) {
    return existing
  }
  const cache = new Map<string, Promise<readonly DiscoveredExtension[]>>()
  webExtensionsCaches.set(extensionsState, cache)
  return cache
}

export const setRuntimeStatus = (status: RuntimeStatus, applicationId?: string): void => {
  update(
    {
      runtimeStatuses: {
        ...get(applicationId).runtimeStatuses,
        [status.id]: { ...status },
      },
    },
    applicationId,
  )
}

export const updateRuntimeStatus = (id: string, statusUpdate: Partial<RuntimeStatus>, applicationId?: string): void => {
  const previousStatus = (get(applicationId).runtimeStatuses[id] as RuntimeStatus | undefined) || createEmptyRuntimeStatus(id)
  setRuntimeStatus(
    {
      ...previousStatus,
      ...statusUpdate,
      id,
    },
    applicationId,
  )
}

export const getRuntimeStatus = (extensionId: string, applicationId?: string): RuntimeStatus | undefined => {
  return get(applicationId).runtimeStatuses[extensionId]
}

const omit = <T>(record: Readonly<Record<string, T>>, id: string): Readonly<Record<string, T>> => {
  const result = { ...record }
  delete result[id]
  return result
}

export const resetExtensionRuntimeState = (extensionId: string, applicationId?: string): void => {
  const currentState = get(applicationId)
  update(
    {
      activatedExtensions: omit(currentState.activatedExtensions, extensionId),
      cachedActivationEvents: omit(currentState.cachedActivationEvents, extensionId),
      runtimeStatuses: omit(currentState.runtimeStatuses, extensionId),
    },
    applicationId,
  )
}

export const resetRuntimeState = (applicationId?: string): void => {
  update(
    {
      activatedExtensions: Object.create(null),
      cachedActivationEvents: Object.create(null),
      runtimeStatuses: Object.create(null),
    },
    applicationId,
  )
}

export const getApplicationIds = (): readonly string[] => applications.keys().toArray()
