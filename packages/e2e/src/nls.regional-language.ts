import type { Test } from '@lvce-editor/test-with-playwright'
import type { ExtensionManifest } from './_extensionManifest.ts'

export const name = 'nls.regional-language'

export const test: Test = async ({ Command, Extension, Settings }) => {
  // there is no de-AT.json, but there is a de.json
  await Settings.update({ 'workbench.language': 'de-AT' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls'))
  const extension = await Command.execute<ExtensionManifest>('ExtensionManagement.getExtension', 'test.nls')
  const expected = '[de] Name'
  if (extension.name !== expected) {
    throw new Error(`Expected name ${JSON.stringify(expected)}, got ${JSON.stringify(extension.name)}`)
  }
}
