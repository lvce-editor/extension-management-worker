import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'nls.language-change'

export const test: Test = async ({ Command, Extension, Settings }) => {
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls'))
  for (const [language, expected] of [
    ['de', '[de] Name'],
    ['en', 'English Name'],
    ['de', '[de] Name'],
  ]) {
    await Settings.update({ 'workbench.language': language })
    const extension = await Command.execute('ExtensionManagement.getExtension', 'test.nls')
    if (extension.name !== expected) {
      throw new Error(`Expected name ${JSON.stringify(expected)} for ${language}, got ${JSON.stringify(extension.name)}`)
    }
  }
}
