import type { Test } from '@lvce-editor/test-with-playwright'
import type { ExtensionManifest } from './_extensionManifest.ts'

export const name = 'nls.view-title'

export const test: Test = async ({ Command, Extension, Settings }) => {
  await Settings.update({ 'workbench.language': 'de' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls'))
  const extension = await Command.execute<ExtensionManifest>('ExtensionManagement.getExtension', 'test.nls')
  const views = extension.views as readonly Readonly<Record<string, unknown>>[]
  const expected = [{ id: 'test.nls.view', kind: 'tree', title: '[de] View' }]
  const actual = views.map(({ id, kind, title }: Readonly<Record<string, unknown>>) => ({ id, kind, title }))
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected views ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
  }
}
