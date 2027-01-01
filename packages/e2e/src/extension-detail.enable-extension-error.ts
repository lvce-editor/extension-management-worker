import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'extension-detail.enable-extension-error'

// Requires the integrated extension detail view and its enablement controls.
export const skip = 1

export const test: Test = async ({ expect, Extension, ExtensionDetail, Locator }) => {
  const extensionUri = import.meta.resolve('../fixtures/extension-enable-error')
  await using _extension = await Extension.addWebExtension(extensionUri)
  await ExtensionDetail.open('test.extension-enable-error')
  await ExtensionDetail.handleClickDisable()
  const enableButton = Locator('.ExtensionDetail [name="Enable"]')
  await expect(enableButton).toBeVisible()
  await ExtensionDetail.handleClickEnable()
  const disableButton = Locator('.ExtensionDetail [name="Disable"]')
  await expect(disableButton).toBeVisible()
}
