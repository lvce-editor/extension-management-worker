import type { Test } from '@lvce-editor/test-with-playwright'
import type { ExtensionManifest } from './_extensionManifest.ts'

export const name = 'extension-manifest.uri'

export const test: Test = async ({ Command, Extension }) => {
  const extensionUri = import.meta.resolve('../fixtures/extension-contributions')
  await using _extension = await Extension.addWebExtension(extensionUri)
  const extension = await Command.execute<ExtensionManifest>('ExtensionManagement.getExtension', 'test.extension-contributions')
  if (extension.uri !== extensionUri) {
    throw new Error(`Expected extension uri ${JSON.stringify(extensionUri)}, got ${JSON.stringify(extension.uri)}`)
  }
}
