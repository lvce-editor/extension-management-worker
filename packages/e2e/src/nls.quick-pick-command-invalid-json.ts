import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'nls.quick-pick-command-invalid-json'

export const test: Test = async ({ expect, Extension, Locator, QuickPick, Settings }) => {
  await Settings.update({ 'workbench.language': 'es' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls'))
  await QuickPick.open()
  await QuickPick.setValue('>Nls Fixture')
  const item = Locator('.QuickPickItem')
  await expect(item).toHaveCount(1)
  await expect(item).toContainText('Nls Fixture: English Command')
}
