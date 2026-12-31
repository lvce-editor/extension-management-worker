import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'nls.view-title'

export const test: Test = async ({ Command, Extension, Settings }) => {
  await Settings.update({ 'workbench.language': 'de' })
  await using _extension = await Extension.addWebExtension(import.meta.resolve('../fixtures/nls'))
  const { views } = await Command.execute('ExtensionManagement.getExtension', 'test.nls')
  const expected = [{ id: 'test.nls.view', kind: 'tree', title: '[de] View' }]
  const actual = views.map(({ id, kind, title }: Readonly<Record<string, unknown>>) => ({ id, kind, title }))
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected views ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
  }
}
