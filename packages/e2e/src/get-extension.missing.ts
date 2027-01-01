import type { Test } from '@lvce-editor/test-with-playwright'
import type { ExtensionManifest } from './_extensionManifest.ts'

export const name = 'get-extension.missing'

export const test: Test = async ({ Command }) => {
  const extension = await Command.execute<ExtensionManifest | undefined>('ExtensionManagement.getExtension', 'test.missing-extension')
  if (extension !== undefined) {
    throw new Error(`Expected missing extension to be undefined, got ${JSON.stringify(extension)}`)
  }
}
