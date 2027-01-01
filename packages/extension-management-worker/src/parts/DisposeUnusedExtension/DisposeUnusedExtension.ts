/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */
import type { ExtensionsState as ExtensionsStateType } from '../ExtensionsState/ExtensionsState.ts'
import * as ActivateByEvent from '../ActivateByEvent/ActivateByEvent.ts'
import { disposeIsolatedExtensionHostWorker } from '../DisposeIsolatedExtensionHostWorker/DisposeIsolatedExtensionHostWorker.ts'
import * as ExtensionApplicationServices from '../ExtensionApplicationServices/ExtensionApplicationServices.ts'
import * as ExtensionsState from '../ExtensionsState/ExtensionsState.ts'
import * as FileChangeHandlerRegistry from '../FileChangeHandlerRegistry/FileChangeHandlerRegistry.ts'
import { getRuntimeId } from '../GetOrCreateIsolatedExtensionHostWorker/GetOrCreateIsolatedExtensionHostWorker.ts'
import * as IsolatedExtensionHostWorkerState from '../IsolatedExtensionHostWorkerState/IsolatedExtensionHostWorkerState.ts'
import * as RendererWorker from '../Rpc/Rpc.ts'

const disposeApplicationExtension = async (extensionId: string, application: ExtensionsStateType): Promise<void> => {
  const { applicationId } = application
  const rpc = IsolatedExtensionHostWorkerState.remove(extensionId, applicationId)
  FileChangeHandlerRegistry.unregister(extensionId, applicationId)
  ActivateByEvent.resetExtensionActivation(extensionId, application)
  ExtensionsState.resetExtensionRuntimeState(extensionId, applicationId)
  const results = await Promise.allSettled([
    ExtensionApplicationServices.disposeExtension(application, extensionId),
    Promise.try(() => rpc?.dispose()),
    RendererWorker.invoke('LaunchIsolatedExtensionHostWorker.disposeIsolatedExtensionHostWorker', getRuntimeId(extensionId, application)),
  ])
  const errors = results.filter((result) => result.status === 'rejected').map((result) => result.reason)
  if (errors.length > 0) throw new AggregateError(errors, `Failed to dispose extension ${extensionId}`)
}

// The runtime must be unregistered before the first await, so that a request
// arriving during the disposal starts a new worker instead of using the old one.
export const disposeUnusedExtension = async (extensionId: string, application: ExtensionsStateType): Promise<void> => {
  if (application.applicationId === undefined) {
    await disposeIsolatedExtensionHostWorker(extensionId)
    return
  }
  await disposeApplicationExtension(extensionId, application)
}
