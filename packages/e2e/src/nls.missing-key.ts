import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'nls.missing-key'

export const test: Test = async ({ Command, Extension, Settings }) => {
  // de.json does not contain a description
  await Settings.update({ 'workbench.language': 'de' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls'))
  const extension = await Command.execute('ExtensionManagement.getExtension', 'test.nls')
  const expected = 'English Description'
  if (extension.description !== expected) {
    throw new Error(`Expected description ${JSON.stringify(expected)}, got ${JSON.stringify(extension.description)}`)
  }
}
