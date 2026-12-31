import type { Test } from '@lvce-editor/test-with-playwright'
import type { ExtensionManifest } from './_extensionManifest.ts'

export const name = 'nls.missing-folder'

export const test: Test = async ({ Command, Extension, Settings }) => {
  await Settings.update({ 'workbench.language': 'de' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls-missing-folder'))
  const extension = await Command.execute<ExtensionManifest>('ExtensionManagement.getExtension', 'test.nls-missing-folder')
  const expected = '<nls.name>'
  if (extension.name !== expected) {
    throw new Error(`Expected name ${JSON.stringify(expected)}, got ${JSON.stringify(extension.name)}`)
  }
}
