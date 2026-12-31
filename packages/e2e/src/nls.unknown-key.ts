import type { Test } from '@lvce-editor/test-with-playwright'
import type { ExtensionManifest } from './_extensionManifest.ts'

export const name = 'nls.unknown-key'

export const test: Test = async ({ Command, Extension, Settings }) => {
  // no nls file contains this key
  await Settings.update({ 'workbench.language': 'de' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls'))
  const extension = await Command.execute<ExtensionManifest>('ExtensionManagement.getExtension', 'test.nls')
  const expected = '<nls.unknown>'
  const keywords = extension.keywords as readonly unknown[]
  if (keywords[0] !== expected) {
    throw new Error(`Expected keywords[0] ${JSON.stringify(expected)}, got ${JSON.stringify(keywords[0])}`)
  }
}
