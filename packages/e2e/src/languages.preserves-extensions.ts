import type { Test } from '@lvce-editor/test-with-playwright'
import type { ExtensionManifest } from './_extensionManifest.ts'

export const name = 'languages.preserves-extensions'

export const test: Test = async ({ Command, Extension }) => {
  const extensionUri = import.meta.resolve('../fixtures/extension-contributions')
  await using _extension = await Extension.addWebExtension(extensionUri)
  const { languages } = await Command.execute<ExtensionManifest>('ExtensionManagement.getExtension', 'test.extension-contributions')
  if (!Array.isArray(languages)) {
    throw new TypeError(`Expected languages to be an array, got ${JSON.stringify(languages)}`)
  }
  const language = languages.find((item) => item.id === 'test-language')
  if (JSON.stringify(language?.extensions) !== JSON.stringify(['.test'])) {
    throw new Error(`Expected language extensions [".test"], got ${JSON.stringify(language?.extensions)}`)
  }
}
