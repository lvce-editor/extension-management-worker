import type { Test } from '@lvce-editor/test-with-playwright'
import type { ExtensionManifest } from './_extensionManifest.ts'

export const name = 'nls.unreadable-file'

export const test: Test = async ({ Command, Extension, Settings }) => {
  // it.json is a directory, so it exists but cannot be read
  await Settings.update({ 'workbench.language': 'it' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls'))
  const extension = await Command.execute<ExtensionManifest>('ExtensionManagement.getExtension', 'test.nls')
  const expected = 'English Name'
  if (extension.name !== expected) {
    throw new Error(`Expected name ${JSON.stringify(expected)}, got ${JSON.stringify(extension.name)}`)
  }
}
