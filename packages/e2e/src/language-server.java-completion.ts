import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'language-server.java-completion'

export const test: Test = async ({ Editor, expect, Extension, FileSystem, Locator, Main, Workspace }) => {
  const extensionUri = import.meta.resolve('../.tmp/java-language-server')
  await using _extension = await Extension.addWebExtension(extensionUri)
  const fixtureUri = import.meta.resolve('../fixtures/java-language-server/workspace')
  const memoryWorkspaceUri = await FileSystem.loadFixture(fixtureUri)
  const workspaceUri = await FileSystem.getTmpDir({ scheme: 'file' })
  await FileSystem.mkdir(`${workspaceUri}/src/main/java/test`)
  let javaSource = ''
  for (const relativePath of ['pom.xml', 'src/main/java/test/Main.java']) {
    const content = await FileSystem.readFile(`${memoryWorkspaceUri}/${relativePath}`)
    await FileSystem.writeFile(`${workspaceUri}/${relativePath}`, content)
    if (relativePath.endsWith('.java')) {
      javaSource = content
    }
  }
  await Workspace.setUri(workspaceUri)
  await Main.openUri(`${workspaceUri}/src/main/java/test/Main.java`)
  await Editor.setCursor(6, 52)

  const expectedCompletion = 'nativeLanguageServerCompletion'
  const completionPrefix = expectedCompletion.slice(0, -5)
  const offset = javaSource.lastIndexOf(completionPrefix) + completionPrefix.length
  let lastCompletionItems: readonly { readonly label?: string }[]
  let deadline: number | undefined
  // eslint-disable-next-line e2e/no-manual-retry -- Language-server indexing continues after activation. Poll the provider before opening the editor UI.
  do {
    lastCompletionItems = await Extension.executeCompletionProvider(
      {
        languageId: 'java',
        text: javaSource,
        uri: `${workspaceUri}/src/main/java/test/Main.java`,
      },
      offset,
    )
    // Server startup precedes the bounded wait for indexed completion results.
    // JDT LS cold start and Maven import can take much longer on shared CI runners.
    // The deadline is still finite, so a server that never produces completions fails below.
    deadline ??= Date.now() + 90_000
    if (lastCompletionItems.some((item) => item.label?.startsWith(expectedCompletion))) {
      break
    }
  } while (Date.now() < deadline)
  if (lastCompletionItems.every((item) => !item.label?.startsWith(expectedCompletion))) {
    throw new Error(`Expected vscode-java completion, got ${JSON.stringify(lastCompletionItems)}`)
  }

  await Editor.openCompletion()

  const completions = Locator('#Completions')
  await expect(completions).toBeVisible()
  const expectedCompletionLabel = `${expectedCompletion} : String`
  const completionItem = Locator('.EditorCompletionItem', { hasText: expectedCompletionLabel })
  await expect(completionItem).toHaveText(expectedCompletionLabel)
}
