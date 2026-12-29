import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'nls.on-disk-valid-translation'

export const test: Test = async ({ Command, Settings }) => {
  await Settings.update({ 'workbench.language': 'de' })
  const extension = await Command.execute('ExtensionManagement.getExtension', 'test.language-server-e2e')
  const expected = '[de] Name'
  if (extension.description !== expected) {
    throw new Error(`Expected description ${JSON.stringify(expected)}, got ${JSON.stringify(extension.description)}`)
  }
}
