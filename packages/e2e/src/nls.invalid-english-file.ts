import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'nls.invalid-english-file'

export const test: Test = async ({ Command, Extension, Settings }) => {
  await Settings.update({ 'workbench.language': 'de' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls-invalid-english'))
  const extension = await Command.execute('ExtensionManagement.getExtension', 'test.nls-invalid-english')
  const expected = '<nls.name>'
  if (extension.name !== expected) {
    throw new Error(`Expected name ${JSON.stringify(expected)}, got ${JSON.stringify(extension.name)}`)
  }
}
