import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'nls.without-placeholders'

export const test: Test = async ({ Command, Extension, Settings }) => {
  await Settings.update({ 'workbench.language': 'de' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/extension-contributions'))
  const extension = await Command.execute('ExtensionManagement.getExtension', 'test.extension-contributions')
  const expected = 'Extension Contributions'
  if (extension.name !== expected) {
    throw new Error(`Expected name ${JSON.stringify(expected)}, got ${JSON.stringify(extension.name)}`)
  }
}
