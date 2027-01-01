import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'language-server.erlang-language-platform-diagnostics'

const expectedMessage = 'Syntax Error'

export const test: Test = async ({ Extension, FileSystem, Workspace }) => {
  const extensionUri = import.meta.resolve('../.tmp/erlang-language-platform')
  await using _extension = await Extension.addWebExtension(extensionUri)
  const fixtureUri = import.meta.resolve('../fixtures/erlang-language-platform/workspace')
  const memoryWorkspaceUri = await FileSystem.loadFixture(fixtureUri)
  const temporaryWorkspaceUri = await FileSystem.getTmpDir({ scheme: 'file' })
  const workspaceUri = /^file:\/\/\/[a-z]:/i.test(temporaryWorkspaceUri) ? temporaryWorkspaceUri.toLowerCase() : temporaryWorkspaceUri
  await FileSystem.mkdir(`${workspaceUri}/src`)
  for (const relativePath of ['.elp.toml', 'build_info.json', 'src/completion.erl', 'src/diagnostic.erl']) {
    const content = await FileSystem.readFile(`${memoryWorkspaceUri}/${relativePath}`)
    await FileSystem.writeFile(`${workspaceUri}/${relativePath}`, content)
  }
  await Workspace.setUri(workspaceUri)
  const documentUri = `${workspaceUri}/src/diagnostic.erl`
  const source = await FileSystem.readFile(documentUri)
  const diagnosticDocument = {
    languageId: 'erlang-language-platform-diagnostic-driver',
    text: source,
    uri: documentUri,
  }
  let lastDiagnostics: readonly { readonly message?: string }[] = []
  const deadline = Date.now() + 30_000
  // eslint-disable-next-line e2e/no-manual-retry -- Language-server indexing continues after activation. Poll the provider before opening the editor UI.
  while (Date.now() < deadline) {
    const diagnosticEdits = await Extension.executeFormattingProvider(diagnosticDocument)
    lastDiagnostics = JSON.parse(diagnosticEdits[0].inserted)
    if (lastDiagnostics.some((diagnostic) => diagnostic.message?.includes(expectedMessage))) {
      break
    }
  }
  if (lastDiagnostics.every((diagnostic) => !diagnostic.message?.includes(expectedMessage))) {
    throw new Error(`Expected Erlang Language Platform diagnostics, got ${JSON.stringify(lastDiagnostics)}`)
  }
}
