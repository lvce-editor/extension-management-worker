import { expect, test } from '@jest/globals'
import { deduplicateExtensionsById } from '../src/parts/DeduplicateExtensionsById/DeduplicateExtensionsById.ts'

test('deduplicateExtensionsById - keeps first position and replaces earlier entry with later one', () => {
  const result = deduplicateExtensionsById([
    { id: 'a', path: 'first' },
    { id: 'b', path: 'b' },
    { id: 'a', path: 'second' },
  ])

  expect(result).toStrictEqual([
    { id: 'a', path: 'second' },
    { id: 'b', path: 'b' },
  ])
})

test('deduplicateExtensionsById - keeps entries without an id', () => {
  const withoutId = { path: 'no-id' }

  const result = deduplicateExtensionsById([{ id: 'a' }, withoutId, { id: 'a' }, withoutId])

  expect(result).toStrictEqual([{ id: 'a' }, withoutId, withoutId])
})
