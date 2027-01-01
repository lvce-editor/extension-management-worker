import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'nls.extension-detail'

export const test: Test = async ({ expect, Extension, ExtensionDetail, Locator, Settings }) => {
  await Settings.update({ 'workbench.language': 'de' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls'))
  await ExtensionDetail.open('test.nls')
  const extensionName = Locator('.ExtensionDetailName')
  const description = Locator('.ExtensionDetailDescription')
  await expect(extensionName).toHaveText('[de] Name')
  await expect(description).toHaveText('English Description')
}
