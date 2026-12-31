import type { Test } from '@lvce-editor/test-with-playwright'
import type { ExtensionManifest } from './_extensionManifest.ts'

export const name = 'nls.on-disk-valid-translation'

export const test: Test = async ({ Command, Settings }) => {
  await Settings.update({ 'workbench.language': 'de' })
  const extension = await Command.execute<ExtensionManifest>('ExtensionManagement.getExtension', 'test.language-server-e2e')
  const expected = '[de] Name'
  if (extension.description !== expected) {
    throw new Error(`Expected description ${JSON.stringify(expected)}, got ${JSON.stringify(extension.description)}`)
  }
}
