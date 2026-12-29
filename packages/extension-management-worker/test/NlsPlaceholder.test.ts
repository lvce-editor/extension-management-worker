import { expect, test } from '@jest/globals'
import { hasPlaceholder, replacePlaceholders } from '../src/parts/NlsPlaceholder/NlsPlaceholder.ts'

const getMessage = (key: string): string | undefined => {
  return key === 'title' ? '[de] Title' : undefined
}

test('hasPlaceholder - finds nested placeholders', () => {
  expect(hasPlaceholder({ commands: [{ id: 'a', label: '<nls.title>' }] })).toBe(true)
})

test('hasPlaceholder - ignores ordinary values', () => {
  expect(hasPlaceholder({ a: null, b: 1, c: ['x', '<nls.>', 'see <nls.title>', '%title%'], d: undefined, e: true })).toBe(false)
  expect(hasPlaceholder(null)).toBe(false)
})

test('hasPlaceholder - ignores language independent fields', () => {
  expect(hasPlaceholder({ activation: ['<nls.title>'], commands: [{ id: '<nls.title>' }], path: '<nls.title>' })).toBe(false)
})

test('replacePlaceholders - replaces nested strings and keeps everything else', () => {
  const manifest = { count: 1, id: '<nls.title>', items: [null, { label: '<nls.title>', when: '<nls.title>' }], name: 'Name', other: '<nls.other>' }
  expect(replacePlaceholders(manifest, getMessage)).toStrictEqual({
    count: 1,
    id: '<nls.title>',
    items: [null, { label: '[de] Title', when: '<nls.title>' }],
    name: 'Name',
    other: '<nls.other>',
  })
})

test('replacePlaceholders - supports empty translations', () => {
  expect(replacePlaceholders('<nls.title>', () => '')).toBe('')
})
