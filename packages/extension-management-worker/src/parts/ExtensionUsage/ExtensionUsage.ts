import type { Rpc } from '@lvce-editor/rpc'
/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */
import type { ExtensionsState as ExtensionsStateType } from '../ExtensionsState/ExtensionsState.ts'
import { disposeUnusedExtension } from '../DisposeUnusedExtension/DisposeUnusedExtension.ts'
import * as ExtensionsState from '../ExtensionsState/ExtensionsState.ts'
import { getAutoDisposeDelay } from '../GetAutoDisposeDelay/GetAutoDisposeDelay.ts'
import { interExtensionId } from '../InferExtensionId/InferExtensionId.ts'
import * as IsolatedExtensionHostWorkerState from '../IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'
import { notifyRunningExtensionsChanged } from '../NotifyRunningExtensionsChanged/NotifyRunningExtensionsChanged.ts'

// Extensions with `"autoDispose": true` in their manifest are stopped once nothing needs them.
// An extension is needed while one of its documents is open or while it is answering a request.
// Afterwards it is kept for a short time, because the next matching document is often opened soon.

interface ProviderContribution {
  readonly fileNames?: readonly string[]
  readonly languageId?: string
}

export interface UsageManifest {
  readonly activation?: unknown
  readonly applicationGeneration?: number | undefined
  readonly applicationId?: string | undefined
  readonly autoDispose?: unknown
  readonly codeLensProviders?: unknown
  readonly hoverProviders?: unknown
  readonly id?: string
  readonly path?: string
  readonly uri?: string
}

export interface OpenDocument {
  readonly languageId: string
  readonly uri: string
}

interface PendingDisposal {
  readonly rpc: Rpc
  timeout: ReturnType<typeof setTimeout> | undefined
}

interface Usage {
  activeRequests: number
  extension: UsageManifest
  pendingDisposal: PendingDisposal | undefined
}

interface Scope {
  readonly application: Pick<ExtensionsStateType, 'applicationGeneration' | 'applicationId'>
  // Undefined until an editor reported its documents. Older editors never do,
  // and without that information no extension can be considered unused.
  documents: readonly OpenDocument[] | undefined
  readonly usages: Map<string, Usage>
}

const scopes = new Map<string, Scope>()

const getScopeKey = ({ applicationGeneration, applicationId }: Scope['application']): string => {
  return JSON.stringify([applicationId ?? null, applicationId === undefined ? null : (applicationGeneration ?? null)])
}

const getScope = (application: Scope['application']): Scope => {
  const key = getScopeKey(application)
  let scope = scopes.get(key)
  if (!scope) {
    scope = {
      application: { applicationGeneration: application.applicationGeneration, applicationId: application.applicationId },
      documents: undefined,
      usages: new Map(),
    }
    scopes.set(key, scope)
  }
  return scope
}

const getExtensionId = (extension: UsageManifest): string => {
  return extension.id || interExtensionId(extension.uri || extension.path || '')
}

const isSupportedActivation = (event: unknown): boolean => {
  return typeof event === 'string' && (event.startsWith('onCodeLens:') || event.startsWith('onHover:'))
}

// Other contributions, for example views or status bar items, can need the extension without an open document.
const canAutoDispose = ({ activation, autoDispose }: UsageManifest): boolean => {
  return autoDispose === true && Array.isArray(activation) && activation.length > 0 && activation.every(isSupportedActivation)
}

const matchesDocument = (contributions: unknown, document: OpenDocument): boolean => {
  if (!Array.isArray(contributions)) {
    return false
  }
  const fileName = document.uri.split('/').at(-1) ?? ''
  return contributions.some((contribution: ProviderContribution | null | undefined) => {
    if (contribution?.languageId !== document.languageId) {
      return false
    }
    return contribution.fileNames === undefined || (Array.isArray(contribution.fileNames) && contribution.fileNames.includes(fileName))
  })
}

const isNeeded = (scope: Scope, { activeRequests, extension }: Usage): boolean => {
  return (
    activeRequests > 0 ||
    scope.documents === undefined ||
    scope.documents.some((document) => matchesDocument(extension.codeLensProviders, document) || matchesDocument(extension.hoverProviders, document))
  )
}

const cancelDisposal = (usage: Usage): void => {
  clearTimeout(usage.pendingDisposal?.timeout)
  usage.pendingDisposal = undefined
}

const disposeNow = async (scope: Scope, extensionId: string, usage: Usage, pending: PendingDisposal): Promise<void> => {
  const { applicationId } = scope.application
  usage.pendingDisposal = undefined
  if (!ExtensionsState.isCurrentApplication(scope.application)) {
    return
  }
  // The extension can have been stopped or replaced by something else in the meantime.
  if (isNeeded(scope, usage) || IsolatedExtensionHostWorkerState.get(extensionId, applicationId) !== pending.rpc) {
    update(scope, extensionId, usage)
    return
  }
  scope.usages.delete(extensionId)
  try {
    await disposeUnusedExtension(extensionId, ExtensionsState.get(applicationId))
  } catch (error) {
    console.error(`[extension-management-worker] Failed to dispose unused extension ${extensionId}`, error)
  }
  if (applicationId === undefined) {
    notifyRunningExtensionsChanged()
  } else {
    notifyRunningExtensionsChanged(applicationId)
  }
}

const scheduleDisposal = async (scope: Scope, extensionId: string, usage: Usage, rpc: Rpc): Promise<void> => {
  const pending: PendingDisposal = { rpc, timeout: undefined }
  usage.pendingDisposal = pending
  const delay = await getAutoDisposeDelay(scope.application.applicationId)
  if (usage.pendingDisposal !== pending) {
    return
  }
  pending.timeout = setTimeout(() => {
    void disposeNow(scope, extensionId, usage, pending)
  }, delay)
}

const update = (scope: Scope, extensionId: string, usage: Usage): void => {
  if (isNeeded(scope, usage)) {
    cancelDisposal(usage)
    return
  }
  const rpc = IsolatedExtensionHostWorkerState.get(extensionId, scope.application.applicationId)
  if (rpc && usage.pendingDisposal?.rpc === rpc) {
    return
  }
  cancelDisposal(usage)
  if (!rpc) {
    scope.usages.delete(extensionId)
    return
  }
  void scheduleDisposal(scope, extensionId, usage, rpc)
}

const getUsage = (scope: Scope, extensionId: string, extension: UsageManifest): Usage => {
  let usage = scope.usages.get(extensionId)
  if (!usage) {
    usage = { activeRequests: 0, extension, pendingDisposal: undefined }
    scope.usages.set(extensionId, usage)
  }
  usage.extension = extension
  return usage
}

// Keeps the extension running until the request has settled. The request must
// look up the runtime inside of the callback, so that it cannot get one that is being disposed.
export const withExtension = async <T>(extension: UsageManifest, request: () => Promise<T>): Promise<T> => {
  if (!canAutoDispose(extension)) {
    return request()
  }
  const scope = getScope(extension)
  const extensionId = getExtensionId(extension)
  const usage = getUsage(scope, extensionId, extension)
  usage.activeRequests++
  cancelDisposal(usage)
  try {
    return await request()
  } finally {
    usage.activeRequests--
    if (scopes.get(getScopeKey(scope.application)) === scope && scope.usages.get(extensionId) === usage) {
      update(scope, extensionId, usage)
    }
  }
}

// An extension can also be started without a request, for example by an activation event.
export const handleActivated = (extension: UsageManifest): void => {
  if (!canAutoDispose(extension)) {
    return
  }
  const scope = getScope(extension)
  const extensionId = getExtensionId(extension)
  update(scope, extensionId, getUsage(scope, extensionId, extension))
}

const isOpenDocument = (value: unknown): value is OpenDocument => {
  return (
    typeof value === 'object' &&
    value !== null &&
    'languageId' in value &&
    typeof value.languageId === 'string' &&
    'uri' in value &&
    typeof value.uri === 'string'
  )
}

// Receives all open documents instead of single changes, so that a lost message cannot keep an extension running forever.
export const handleOpenDocumentsChanged = (extensionsState: ExtensionsStateType, documents: readonly OpenDocument[]): void => {
  if (!Array.isArray(documents)) {
    throw new TypeError('Expected documents to be an array')
  }
  const scope = getScope(extensionsState)
  scope.documents = documents.filter(isOpenDocument)
  for (const [extensionId, usage] of scope.usages) {
    update(scope, extensionId, usage)
  }
}

const clearScope = (scope: Scope): void => {
  for (const usage of scope.usages.values()) {
    cancelDisposal(usage)
  }
  scope.usages.clear()
}

export const disposeApplication = (application: Scope['application']): void => {
  const key = getScopeKey(application)
  const scope = scopes.get(key)
  if (!scope) {
    return
  }

  scopes.delete(key)
  clearScope(scope)
}

export const reset = (): void => {
  for (const scope of scopes.values()) {
    clearScope(scope)
  }
  scopes.clear()
}
