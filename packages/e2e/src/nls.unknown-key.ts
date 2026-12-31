import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'nls.unknown-key'

export const test: Test = async ({ Command, Extension, Settings }) => {
  // no nls file contains this key
  await Settings.update({ 'workbench.language': 'de' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls'))
  const extension = await Command.execute('ExtensionManagement.getExtension', 'test.nls')
  const expected = '<nls.unknown>'
  if (extension.keywords[0] !== expected) {
    throw new Error(`Expected keywords[0] ${JSON.stringify(expected)}, got ${JSON.stringify(extension.keywords[0])}`)
  }
}
