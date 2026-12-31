import type { Test } from '@lvce-editor/test-with-playwright'
import type { ExtensionManifest } from './_extensionManifest.ts'

export const name = 'nls.broken-extension-does-not-affect-others'

export const test: Test = async ({ Command, Extension, Settings }) => {
  await Settings.update({ 'workbench.language': 'de' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls-invalid-english'))
  await using _extension2 = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls-missing-folder'))
  await using _extension3 = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls'))
  const extension = await Command.execute<ExtensionManifest>('ExtensionManagement.getExtension', 'test.nls')
  const expected = '[de] Name'
  if (extension.name !== expected) {
    throw new Error(`Expected name ${JSON.stringify(expected)}, got ${JSON.stringify(extension.name)}`)
  }
}
