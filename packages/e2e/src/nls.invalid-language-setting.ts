import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'nls.invalid-language-setting'

export const test: Test = async ({ Command, Extension, Settings }) => {
  // the setting must not be usable to read other files
  await Settings.update({ 'workbench.language': '../nls/de' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls'))
  const extension = await Command.execute('ExtensionManagement.getExtension', 'test.nls')
  const expected = 'English Name'
  if (extension.name !== expected) {
    throw new Error(`Expected name ${JSON.stringify(expected)}, got ${JSON.stringify(extension.name)}`)
  }
}
