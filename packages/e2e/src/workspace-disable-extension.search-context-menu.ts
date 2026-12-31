import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'workspace-disable-extension.search-context-menu'

// Requires the integrated workspace extension enablement commands and persisted workspace settings.
export const skip = 1

export const test: Test = async ({ ContextMenu, Extension, ExtensionSearch, FileSystem, Workspace }) => {
  const workspaceUri = await Workspace.openTmpDir()
  const extensionUri = import.meta.resolve('../fixtures/extension-enable')
  await using _extension = await Extension.addWebExtension(extensionUri)
  await ExtensionSearch.open()
  await ExtensionSearch.handleInput('test.extension-enable')

  await ExtensionSearch.handleContextMenu(2, 10, 10)
  await ContextMenu.selectItem('Disable (Workspace)')

  await FileSystem.shouldHaveFile(
    `${workspaceUri}/.lvce/disabled-extensions.json`,
    '{\n  "disabledExtensions": [\n    "test.extension-enable"\n  ]\n}\n',
  )
}
