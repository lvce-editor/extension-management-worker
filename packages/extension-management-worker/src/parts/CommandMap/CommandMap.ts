/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */

import type { ExtensionsState as ExtensionState } from '../ExtensionsState/ExtensionsState.ts'
import { activateByEvent } from '../ActivateByEvent/ActivateByEvent.ts'
import { addExtension } from '../AddExtension/AddExtension.ts'
import { addWebExtension } from '../AddWebExtension/AddWebExtension.ts'
import { checkForExtensionChanges } from '../CheckForExtensionChanges/CheckForExtensionChanges.ts'
import { createWebViewWorkerRpc2 } from '../CreateWebViewRpc2/CreateWebViewRpc2.ts'
import { createWebViewWorkerRpc } from '../CreateWebViewRpc/CreateWebViewRpc.ts'
import { disableExtension2 } from '../DisableExtension2/DisableExtension2.ts'
import { disableExtension } from '../DisableExtension/DisableExtension.ts'
import { disableWorkspaceExtension } from '../DisableWorkspaceExtension/DisableWorkspaceExtension.ts'
import { disposeAllExtensionRuntimes, disposeForHotReload } from '../DisposeAllExtensionRuntimes/DisposeAllExtensionRuntimes.ts'
import { disposeExtensionApplication } from '../DisposeExtensionApplication/DisposeExtensionApplication.ts'
import { enableExtension2 } from '../EnableExtension2/EnableExtension2.ts'
import { enableExtension } from '../EnableExtension/EnableExtension.ts'
import { enableWorkspaceExtension } from '../EnableWorkspaceExtension/EnableWorkspaceExtension.ts'
import { executeCodeLensProviders, resolveCodeLens } from '../ExecuteCodeLensProvider/ExecuteCodeLensProvider.ts'
import { executeCommand, executeExtensionCommand } from '../ExecuteCommand/ExecuteCommand.ts'
import { executeCompletionProvider, executeResolveCompletionItemProvider } from '../ExecuteCompletionProvider/ExecuteCompletionProvider.ts'
import { executeDiagnosticProvider, streamDiagnosticProvider } from '../ExecuteDiagnosticProvider/ExecuteDiagnosticProvider.ts'
import { executeFileRenameProviders } from '../ExecuteFileRenameProviders/ExecuteFileRenameProviders.ts'
import {
  executeFileSystemProviderIsReadonly,
  executeFileSystemProviderGetOpenExternalPath,
  executeFileSystemProviderMkdir,
  executeFileSystemProviderReadDirWithFileTypes,
  executeFileSystemProviderReadFile,
  executeFileSystemProviderRemove,
  executeFileSystemProviderRename,
  executeFileSystemProviderGetDirectoryVersion,
  executeFileSystemProviderStat,
  executeFileSystemProviderWriteFile,
} from '../ExecuteFileSystemProviderReadFile/ExecuteFileSystemProviderReadFile.ts'
import { executeFormattingProvider } from '../ExecuteFormattingProvider/ExecuteFormattingProvider.ts'
import { executeHoverProvider } from '../ExecuteHoverProvider/ExecuteHoverProvider.ts'
import {
  executeCodeActionProviders,
  executeLanguageProvider,
  executeOrganizeImportsProvider,
  executeSourceActionProvider,
} from '../ExecuteLanguageProvider/ExecuteLanguageProvider.ts'
import { executeProvidersByEvent } from '../ExecuteProvidersByEvent/ExecuteProvidersByEvent.ts'
import { executeSignatureHelpProvider } from '../ExecuteSignatureHelpProvider/ExecuteSignatureHelpProvider.ts'
import {
  executeRequiredSourceControlProvider,
  executeSourceControlProvider,
  getEnabledSourceControlProviderIds,
} from '../ExecuteSourceControlProvider/ExecuteSourceControlProvider.ts'
import { readFile as readExtensionApiFile } from '../ExtensionApiFileSystem/ExtensionApiFileSystem.ts'
import * as ExtensionApplicationServices from '../ExtensionApplicationServices/ExtensionApplicationServices.ts'
import * as ExtensionFileWatcher from '../ExtensionFileWatcher/ExtensionFileWatcher.ts'
import { clearOutputChannel, getOutputChannelProviders, readOutputChannel } from '../ExtensionOutputChannel/ExtensionOutputChannel.ts'
import * as ExtensionsState from '../ExtensionsState/ExtensionsState.ts'
import * as ExtensionUsage from '../ExtensionUsage/ExtensionUsage.ts'
import * as ExtensionView from '../ExtensionView/ExtensionView.ts'
import { getAccessToken } from '../GetAccessToken/GetAccessToken.ts'
import { getAllExtensionsWithState } from '../GetAllExtensionsWithState/GetAllExtensionsWithState.ts'
import { getColorThemeCss, getColorThemeCssFromJson } from '../GetColorThemeCss/GetColorThemeCss.ts'
import { getColorThemeJson } from '../GetColorThemeJson/GetColorThemeJson.ts'
import { getColorThemeNames } from '../GetColorThemeNames/GetColorThemeNames.ts'
import { getDynamicWebExtensions } from '../GetDynamicWebExtensions/GetDynamicWebExtensions.ts'
import { getExplorerContextMenuEntries } from '../GetExplorerContextMenuEntries/GetExplorerContextMenuEntries.ts'
import { getExtension } from '../GetExtension/GetExtension.ts'
import { getAllExtensions } from '../GetExtensions/GetExtensions.ts'
import { getKeyBindings } from '../GetKeyBindings/GetKeyBindings.ts'
import { getQuickPickCommands } from '../GetQuickPickCommands/GetQuickPickCommands.ts'
import { getRemoteUrlForWebView } from '../GetRemoteUrlForWebView/GetRemoteUrlForWebView.ts'
import { getRpcInfo } from '../GetRpcInfo/GetRpcInfo.ts'
import { getRunningExtensions } from '../GetRunningExtensions/GetRunningExtensions.ts'
import { getRuntimeStatus } from '../GetRuntimeStatus/GetRuntimeStatus.ts'
import { getStatusBarItemContextMenuItems, getStatusBarItems } from '../GetStatusBarItems/GetStatusBarItems.ts'
import { getViews } from '../GetViews/GetViews.ts'
import { getViewsFromExtensions } from '../GetViewsFromExtensions/GetViewsFromExtensions.ts'
import { getWorkspaceProgressData } from '../GetWorkspaceProgressData/GetWorkspaceProgressData.ts'
import { handleData } from '../HandleData/HandleData.ts'
import { handleFileChanges } from '../HandleFileChanges/HandleFileChanges.ts'
import { handleMessagePort } from '../HandleMessagePort/HandleMessagePort.ts'
import { handleUncaughtExtensionError } from '../HandleUncaughtExtensionError/HandleUncaughtExtensionError.ts'
import { handleViewContextChange } from '../HandleViewContextChange/HandleViewContextChange.ts'
import { initialize, type InitializeCommand } from '../Initialize/Initialize.ts'
import { installExtension } from '../InstallExtension/InstallExtension.ts'
import { invalidateExtensionsCache } from '../InvalidateExtensionsCache/InvalidateExtensionsCache.ts'
import { getLanguages } from '../Languages/Languages.ts'
import { handleLinkedExtensionChange } from '../LinkedExtensionHotReload/LinkedExtensionHotReload.ts'
import {
  clearNotifications,
  dismissNotification,
  getNotificationCount,
  getNotifications,
  hideNotificationsFromExtension,
  createNotification,
} from '../Notifications/Notifications.ts'
import { getPreference, setPreference } from '../Preferences/Preferences.ts'
import { reloadApplicationExtension } from '../ReloadApplicationExtension/ReloadApplicationExtension.ts'
import { removeWebExtension } from '../RemoveWebExtension/RemoveWebExtension.ts'
import * as ApplicationRendererWorker from '../Rpc/Rpc.ts'
import { sendMessagePortToElectron } from '../SendMessagePortToElectron/SendMessagePortToElectron.ts'
import { sendMessagePortToFileSystemWorker } from '../SendMessagePortToFileSystemWorker/SendMessagePortToFileSystemWorker.ts'
import { showDialog } from '../ShowDialog/ShowDialog.ts'
import { showQuickInput } from '../ShowQuickInput/ShowQuickInput.ts'
import { showQuickPick } from '../ShowQuickPick/ShowQuickPick.ts'
import * as StatusBarHandleChange from '../StatusBarHandleChange/StatusBarHandleChange.ts'
import { uninstallExtension } from '../UninstallExtension/UninstallExtension.ts'
import * as WebRtc from '../WebRtc/WebRtc.ts'
import * as WorkspaceProgressHandleChange from '../WorkspaceProgressHandleChange/WorkspaceProgressHandleChange.ts'
import * as WorkspaceTransport from '../WorkspaceTransport/WorkspaceTransport.ts'

const wrapCommand = <Args extends readonly unknown[], Result>(command: (extensionsState: ExtensionState, ...args: Args) => Result) => {
  const wrapped = (...args: Args): Result => {
    return command(ExtensionsState.get(), ...args)
  }
  return Object.assign(wrapped, { withState: command })
}

const wrapSourceControlProviderCommand = (methodName: string): ((providerId: string, ...args: readonly unknown[]) => Promise<unknown>) => {
  return wrapCommand((extensionsState, providerId: string, ...args: readonly unknown[]) => {
    return executeRequiredSourceControlProvider(extensionsState, providerId, methodName, ...args)
  })
}

type ScopedCommand = ((...args: never[]) => unknown) & {
  readonly withState?: (state: ExtensionState, ...args: never[]) => unknown
}

const sharedApplicationCommands = new Set([
  'Extensions.getColorThemeCss',
  'Extensions.getColorThemeCssFromJson',
  'Extensions.getColorThemeJson',
  'Extensions.getColorThemeNames',
])

const invokeForApplication = async (applicationId: string, method: string, ...args: readonly unknown[]): Promise<unknown> => {
  const application = ExtensionsState.get(applicationId)
  const command = (commandMap as Record<string, ScopedCommand | undefined>)[method]
  if (command?.withState) {
    return command.withState(application, ...(args as never[]))
  }
  if (command && sharedApplicationCommands.has(method)) {
    return command(...(args as never[]))
  }
  switch (method) {
    case 'ExtensionApi.readFile':
      return ApplicationRendererWorker.invoke('Application.execute', applicationId, 'FileSystem.readFile', ...args)
    case 'ExtensionHostDialog.showDialog':
      return ApplicationRendererWorker.invoke('Application.execute', applicationId, 'Dialog.show', ...args)
    case 'ExtensionHostQuickPick.showQuickInput':
    case 'ExtensionHostQuickPick.showQuickPick':
      return ApplicationRendererWorker.invoke('Application.execute', applicationId, method, ...args)
    case 'Extensions.activateByEvent':
      return activateByEvent(args[0] as string, args[1] as string, (args[2] as number | undefined) ?? application.platform, application)
    case 'Extensions.createWebViewWorkerRpc':
      return ExtensionApplicationServices.createWorker(
        application,
        args[0] as Parameters<typeof ExtensionApplicationServices.createWorker>[1],
        args[1] as MessagePort,
        true,
      )
    case 'Extensions.createWebViewWorkerRpc2':
      return ExtensionApplicationServices.createWorker(
        application,
        args[0] as Parameters<typeof ExtensionApplicationServices.createWorker>[1],
        args[1] as MessagePort,
      )
    case 'Extensions.disposeWebViewWorkerRpc':
      return ExtensionApplicationServices.disposeWorker(application, args[0])
    case 'Extensions.getAllExtensions':
      return getAllExtensionsWithState(
        application,
        (args[0] as string | undefined) || '',
        (args[1] as number | undefined) ?? application.platform,
        args[2] as readonly string[] | undefined,
      )
    case 'Extensions.getDynamicWebExtensions':
      return application.webExtensions
    case 'Extensions.getPreference':
      return ApplicationRendererWorker.invoke('Application.execute', applicationId, 'Preferences.get', ...args)
    case 'Extensions.getQuickPickCommands':
      return getQuickPickCommands(
        application,
        (args[0] as string | undefined) || '',
        (args[1] as number | undefined) ?? application.platform,
        args[2] as string | undefined,
      )
    case 'Extensions.getRpcInfo':
      return ExtensionApplicationServices.getRpcInfo(application, args[0] as string)
    case 'Extensions.getRuntimeStatus':
      return ExtensionsState.getRuntimeStatus(args[0] as string, applicationId)
    case 'Extensions.getStatusBarItemContextMenuItems':
      return getStatusBarItemContextMenuItems(args[0] as string, args[1] as string, applicationId)
    case 'Extensions.getStatusBarItems':
      return getStatusBarItems(applicationId)
    case 'Extensions.getViews': {
      const extensions = await getAllExtensionsWithState(
        application,
        (args[0] as string | undefined) || '',
        (args[1] as number | undefined) ?? application.platform,
      )
      return getViewsFromExtensions(extensions, (args[0] as string | undefined) || '', (args[1] as number | undefined) ?? application.platform)
    }
    case 'Extensions.handleFileChanges':
      return handleFileChanges(args[0] as Parameters<typeof handleFileChanges>[0], applicationId)
    case 'Extensions.requestViewRerender':
      return ExtensionView.requestViewRerender(args[0] as number, applicationId)
    case 'Extensions.sendMessagePortToFileSystemWorker':
      return ExtensionApplicationServices.createFileSystemPort(application, args[0] as MessagePort)
    case 'Extensions.setPreference':
      return ApplicationRendererWorker.invoke('Application.execute', applicationId, 'Preferences.update', { [args[0] as string]: args[1] })
    case 'Extensions.showNotification':
      return ApplicationRendererWorker.invoke('Application.execute', applicationId, 'Notification.create', ...args)
    case 'StatusBar.handleChange':
      return StatusBarHandleChange.handleChange(args[0] as string, applicationId)
    default:
      throw new Error(`Extension command does not support application context: ${method}`)
  }
}

const { createViewInstance } = ExtensionView
const initializeWorker: InitializeCommand = initialize

export const commandMap = {
  'ExtensionApi.readFile': readExtensionApiFile,
  'ExtensionHost.sourceControlGetChangedFiles': wrapSourceControlProviderCommand('executeSourceControlGetChangedFiles'),
  'ExtensionHostDialog.showDialog': showDialog,
  'ExtensionHostQuickPick.showQuickInput': showQuickInput,
  'ExtensionHostQuickPick.showQuickPick': showQuickPick,
  'ExtensionHostSourceControl.acceptInput': wrapSourceControlProviderCommand('executeSourceControlAcceptInput'),
  'ExtensionHostSourceControl.add': wrapSourceControlProviderCommand('executeSourceControlAdd'),
  'ExtensionHostSourceControl.discard': wrapSourceControlProviderCommand('executeSourceControlDiscard'),
  'ExtensionHostSourceControl.generateCommitMessage': wrapSourceControlProviderCommand('executeSourceControlGenerateCommitMessage'),
  'ExtensionHostSourceControl.getBadgeCount': wrapSourceControlProviderCommand('executeSourceControlGetBadgeCount'),
  'ExtensionHostSourceControl.getChangedFiles': wrapSourceControlProviderCommand('executeSourceControlGetChangedFiles'),
  'ExtensionHostSourceControl.getCurrentBranch': wrapSourceControlProviderCommand('executeSourceControlGetCurrentBranch'),
  'ExtensionHostSourceControl.getDefaultCommitMessage': wrapSourceControlProviderCommand('executeSourceControlGetDefaultCommitMessage'),
  'ExtensionHostSourceControl.getEnabledProviderIds': wrapCommand(getEnabledSourceControlProviderIds),
  'ExtensionHostSourceControl.getFeatures': wrapSourceControlProviderCommand('executeSourceControlGetFeatures'),
  'ExtensionHostSourceControl.getFileBefore': wrapSourceControlProviderCommand('executeSourceControlGetFileBefore'),
  'ExtensionHostSourceControl.getFileDecorations': wrapSourceControlProviderCommand('executeSourceControlGetFileDecorations'),
  'ExtensionHostSourceControl.getGroups': wrapSourceControlProviderCommand('executeSourceControlGetGroups'),
  'ExtensionHostSourceControl.getIconDefinitions': async (): Promise<readonly string[]> => [],
  'ExtensionHostSourceControl.getProgress': wrapSourceControlProviderCommand('executeSourceControlGetProgress'),
  'Extensions.activateByEvent': activateByEvent,
  'Extensions.addExtension': addExtension,
  'Extensions.addWebExtension': addWebExtension,
  'Extensions.checkForExtensionChanges': checkForExtensionChanges,
  'Extensions.clearNotifications': clearNotifications,
  'Extensions.clearOutputChannel': wrapCommand(clearOutputChannel),
  'Extensions.connectWorkspaceFileWatcher': WorkspaceTransport.connectFileWatcher,
  'Extensions.connectWorkspaceTerminal': WorkspaceTransport.connectTerminal,
  'Extensions.createApplication': ExtensionsState.createApplication,
  'Extensions.createViewInstance': createViewInstance,
  'Extensions.createWebViewWorkerRpc': createWebViewWorkerRpc,
  'Extensions.createWebViewWorkerRpc2': createWebViewWorkerRpc2,
  'Extensions.disable': disableExtension,
  'Extensions.disable2': disableExtension2,
  'Extensions.disableWorkspace': disableWorkspaceExtension,
  'Extensions.dismissNotification': dismissNotification,
  'Extensions.dispatchViewEvent': ExtensionView.dispatchViewEvent,
  'Extensions.disposeAllRuntimes': disposeAllExtensionRuntimes,
  'Extensions.disposeApplication': disposeExtensionApplication,
  'Extensions.disposeForHotReload': disposeForHotReload,
  'Extensions.disposeViewInstance': ExtensionView.disposeViewInstance,
  'Extensions.enable': enableExtension,
  'Extensions.enable2': enableExtension2,
  'Extensions.enableWorkspace': enableWorkspaceExtension,
  'Extensions.executeCodeActionProviders': wrapCommand(executeCodeActionProviders),
  'Extensions.executeCodeLensProviders': wrapCommand(executeCodeLensProviders),
  'Extensions.executeCommand': wrapCommand(executeCommand),
  'Extensions.executeCompletionProvider': wrapCommand(executeCompletionProvider),
  'Extensions.executeDiagnosticProvider': wrapCommand(executeDiagnosticProvider),
  'Extensions.executeExtensionCommand': wrapCommand(executeExtensionCommand),
  'Extensions.executeFileRenameProviders': wrapCommand(executeFileRenameProviders),
  'Extensions.executeFileSystemProviderGetDirectoryVersion': wrapCommand(executeFileSystemProviderGetDirectoryVersion),
  'Extensions.executeFileSystemProviderGetOpenExternalPath': wrapCommand(executeFileSystemProviderGetOpenExternalPath),
  'Extensions.executeFileSystemProviderIsReadonly': wrapCommand(executeFileSystemProviderIsReadonly),
  'Extensions.executeFileSystemProviderMkdir': wrapCommand(executeFileSystemProviderMkdir),
  'Extensions.executeFileSystemProviderReadDirWithFileTypes': wrapCommand(executeFileSystemProviderReadDirWithFileTypes),
  'Extensions.executeFileSystemProviderReadFile': wrapCommand(executeFileSystemProviderReadFile),
  'Extensions.executeFileSystemProviderRemove': wrapCommand(executeFileSystemProviderRemove),
  'Extensions.executeFileSystemProviderRename': wrapCommand(executeFileSystemProviderRename),
  'Extensions.executeFileSystemProviderStat': wrapCommand(executeFileSystemProviderStat),
  'Extensions.executeFileSystemProviderWriteFile': wrapCommand(executeFileSystemProviderWriteFile),
  'Extensions.executeFormattingProvider': wrapCommand(executeFormattingProvider),
  'Extensions.executeHoverProvider': wrapCommand(executeHoverProvider),
  'Extensions.executeLanguageProvider': wrapCommand(executeLanguageProvider),
  'Extensions.executeOrganizeImportsProvider': wrapCommand(executeOrganizeImportsProvider),
  'Extensions.executeProvidersByEvent': wrapCommand(executeProvidersByEvent),
  'Extensions.executeResolveCompletionItemProvider': wrapCommand(executeResolveCompletionItemProvider),
  'Extensions.executeSignatureHelpProvider': wrapCommand(executeSignatureHelpProvider),
  'Extensions.executeSourceActionProvider': wrapCommand(executeSourceActionProvider),
  'Extensions.executeSourceControlProvider': wrapCommand(executeSourceControlProvider),
  'Extensions.executeWorkspaceRequest': WorkspaceTransport.request,
  'Extensions.getAccessToken': getAccessToken,
  'Extensions.getAllExtensions': getAllExtensions,
  'Extensions.getColorThemeCss': getColorThemeCss,
  'Extensions.getColorThemeCssFromJson': getColorThemeCssFromJson,
  'Extensions.getColorThemeJson': getColorThemeJson,
  'Extensions.getColorThemeNames': getColorThemeNames,
  'Extensions.getDynamicWebExtensions': getDynamicWebExtensions,
  'Extensions.getEnabledSourceControlProviderIds': wrapCommand(getEnabledSourceControlProviderIds),
  'Extensions.getExplorerContextMenuEntries': wrapCommand(getExplorerContextMenuEntries),
  'Extensions.getExtension': getExtension,
  'Extensions.getKeyBindings': getKeyBindings,
  'Extensions.getLanguages': wrapCommand((state, platform, assetDir) => getLanguages(platform, assetDir, state)),
  'Extensions.getNotificationCount': getNotificationCount,
  'Extensions.getNotifications': getNotifications,
  'Extensions.getOutputChannelProviders': wrapCommand(getOutputChannelProviders),
  'Extensions.getPreference': getPreference,
  'Extensions.getQuickPickCommands': wrapCommand(getQuickPickCommands),
  'Extensions.getRemoteUrlForWebView': getRemoteUrlForWebView,
  'Extensions.getRpcInfo': getRpcInfo,
  'Extensions.getRunningExtensions': getRunningExtensions,
  'Extensions.getRuntimeStatus': getRuntimeStatus,
  'Extensions.getStatusBarItemContextMenuItems': getStatusBarItemContextMenuItems,
  'Extensions.getStatusBarItems': getStatusBarItems,
  'Extensions.getViewActions': ExtensionView.getViewActions,
  'Extensions.getViewActionsDom': ExtensionView.getViewActionsDom,
  'Extensions.getViewInstanceState': ExtensionView.getViewInstanceState,
  'Extensions.getViewMenuEntries': ExtensionView.getViewMenuEntries,
  'Extensions.getViews': getViews,
  'Extensions.getWorkspaceProgressData': wrapCommand((extensionsState) => getWorkspaceProgressData(extensionsState.applicationId)),
  'Extensions.getWorkspaceTransportUri': WorkspaceTransport.getWorkspaceTransportUri,
  'Extensions.handleData': handleData,
  'Extensions.handleFileChanges': handleFileChanges,
  'Extensions.handleFileWatcherEvent': ExtensionFileWatcher.handleEvent,
  'Extensions.handleLinkedExtensionChange': handleLinkedExtensionChange,
  'Extensions.handleMessagePort': handleMessagePort,
  'Extensions.handleOpenDocumentsChanged': wrapCommand(ExtensionUsage.handleOpenDocumentsChanged),
  'Extensions.handleUncaughtExtensionError': handleUncaughtExtensionError,
  'Extensions.handleViewContextChange': handleViewContextChange,
  'Extensions.hideNotificationsFromExtension': hideNotificationsFromExtension,
  'Extensions.initialize': initializeWorker,
  'Extensions.install': installExtension,
  'Extensions.invalidateExtensionsCache': invalidateExtensionsCache,
  'Extensions.invokeForApplication': invokeForApplication,
  'Extensions.readOutputChannel': wrapCommand(readOutputChannel),
  'Extensions.reloadApplicationExtension': reloadApplicationExtension,
  'Extensions.removeWebExtension': removeWebExtension,
  'Extensions.renderViewInstance': ExtensionView.renderViewInstance,
  'Extensions.requestViewRerender': ExtensionView.requestViewRerender,
  'Extensions.resolveCodeLens': wrapCommand(resolveCodeLens),
  'Extensions.saveViewInstanceState': ExtensionView.saveViewInstanceState,
  'Extensions.sendMessagePortToElectron': sendMessagePortToElectron,
  'Extensions.sendMessagePortToFileSystemWorker': sendMessagePortToFileSystemWorker,
  'Extensions.setPreference': setPreference,
  'Extensions.setViewInstanceActive': ExtensionView.setViewInstanceActive,
  'Extensions.setViewInstanceState': ExtensionView.setViewInstanceState,
  'Extensions.showNotification': (type: string, message: string): Promise<void> => createNotification('unknown.extension', type, message),
  'Extensions.showViewContextMenu': ExtensionView.showViewContextMenu,
  'Extensions.streamDiagnosticProvider': wrapCommand(streamDiagnosticProvider),
  'Extensions.uninstall': uninstallExtension,
  'StatusBar.handleChange': StatusBarHandleChange.handleChange,
  'WebRtc.readMicLevels': WebRtc.readMicLevels,
  'WebRtc.setRemoteDescription': WebRtc.setRemoteDescription,
  'WebRtc.startWebRtcAudioStream': WebRtc.startWebRtcAudioStream,
  'WebRtc.stopWebRtcAudioStream': WebRtc.stopWebRtcAudioStream,
  'WorkspaceProgress.handleChange': WorkspaceProgressHandleChange.handleChange,
} satisfies Record<string, ScopedCommand>
