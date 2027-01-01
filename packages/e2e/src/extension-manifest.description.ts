import type { Test } from '@lvce-editor/test-with-playwright'
import type { ExtensionManifest } from './_extensionManifest.ts'

export const name = 'extension-manifest.description'

export const test: Test = async ({ Command, Extension }) => {
  const extensionUri = import.meta.resolve('../fixtures/extension-contributions')
  await using _extension = await Extension.addWebExtension(extensionUri)
  const extension = await Command.execute<ExtensionManifest>('ExtensionManagement.getExtension', 'test.extension-contributions')
  const expected = 'Exercises extension manifest contributions in end-to-end tests'
  if (extension.description !== expected) {
    throw new Error(`Expected extension description ${JSON.stringify(expected)}, got ${JSON.stringify(extension.description)}`)
  }
}
