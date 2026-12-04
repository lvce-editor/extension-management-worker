import { RendererWorker } from '@lvce-editor/rpc-registry'
import * as ExtensionsState from '../ExtensionsState/ExtensionsState.ts'
import { initializeMainProcess } from '../InitializeMainProcess/InitializeMainProcess.ts'
import { initializeSharedProcess } from '../InitializeSharedProcess/InitializeSharedProcess.ts'
import * as LinkedExtensionHotReload from '../LinkedExtensionHotReload/LinkedExtensionHotReload.ts'

interface DevelopmentConfig {
  readonly extensions?: readonly { readonly path: string; readonly uri: string }[]
  readonly hotReload?: boolean
}

interface InitializeDependencies {
  readonly configureHotReload: typeof LinkedExtensionHotReload.configure
  readonly initializeMainProcess: typeof initializeMainProcess
  readonly initializeSharedProcess: typeof initializeSharedProcess
  readonly invokeRenderer: typeof RendererWorker.invoke
}

const defaultDependencies: InitializeDependencies = {
  configureHotReload: LinkedExtensionHotReload.configure,
  initializeMainProcess,
  initializeSharedProcess,
  invokeRenderer: RendererWorker.invoke,
}

type InitializeArguments = readonly [platform: number, developmentConfig?: DevelopmentConfig, dependencies?: InitializeDependencies]

export type InitializeCommand = (...args: InitializeArguments) => Promise<void>

export const initialize: InitializeCommand = async (
  ...[platform, developmentConfig = {}, dependencies = defaultDependencies]: InitializeArguments
) => {
  ExtensionsState.setPlatform(platform)
  await Promise.all([dependencies.initializeMainProcess(platform), dependencies.initializeSharedProcess(platform)])
  const extensions = developmentConfig.extensions || []
  dependencies.configureHotReload(extensions)
  if (developmentConfig.hotReload && extensions.length > 0) {
    await dependencies.invokeRenderer('ExtensionHotReload.watch', extensions)
  }
}
