import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'language-server.zig-diagnostics'

export const test: Test = async ({ Editor, Extension, FileSystem, Main, Settings, Workspace }) => {
  const extensionUri = import.meta.resolve('../.tmp/zig-language-server')
  await using _extension = await Extension.addWebExtension(extensionUri)
  const fixtureUri = import.meta.resolve('../fixtures/zig-language-server/workspace')
  const memoryWorkspaceUri = await FileSystem.loadFixture(fixtureUri)
  const workspaceUri = await FileSystem.getTmpDir({ scheme: 'file' })
  await FileSystem.mkdir(`${workspaceUri}/src`)
  const relativePath = 'src/diagnostic.zig'
  const content = await FileSystem.readFile(`${memoryWorkspaceUri}/${relativePath}`)
  await FileSystem.writeFile(`${workspaceUri}/${relativePath}`, content)
  await Workspace.setUri(workspaceUri)

  await Settings.update({ 'editor.diagnostics': true })
  await Main.openUri(`${workspaceUri}/${relativePath}`)

  // Native diagnostics arrive asynchronously after the editor opens.
  const deadline = Date.now() + 5000
  while (true) {
    try {
      await Editor.shouldHaveDiagnostics([
        {
          columnIndex: 8,
          endColumnIndex: 20,
          endRowIndex: 1,
          message: "use of undeclared identifier 'unknown_name'",
          rowIndex: 1,
          source: 'zls',
          type: 'error',
        },
      ])
      return
    } catch (error) {
      if (Date.now() >= deadline) {
        throw error
      }
    }
  }
}
