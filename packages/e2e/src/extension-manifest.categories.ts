import type { Test } from '@lvce-editor/test-with-playwright'
import type { ExtensionManifest } from './_extensionManifest.ts'

export const name = 'extension-manifest.categories'

export const test: Test = async ({ Command, Extension }) => {
  const extensionUri = import.meta.resolve('../fixtures/extension-contributions')
  await using _extension = await Extension.addWebExtension(extensionUri)
  const extension = await Command.execute<ExtensionManifest>('ExtensionManagement.getExtension', 'test.extension-contributions')
  const expected = ['Programming Languages', 'Themes']
  if (JSON.stringify(extension.categories) !== JSON.stringify(expected)) {
    throw new Error(`Expected extension categories ${JSON.stringify(expected)}, got ${JSON.stringify(extension.categories)}`)
  }
}
