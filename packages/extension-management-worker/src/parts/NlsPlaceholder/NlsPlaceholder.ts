/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types */
const prefix = '<nls.'
const suffix = '>'

// Identifiers, file locations and conditions must be the same in every language.
const languageIndependentFields = new Set([
  'activation',
  'activationEvents',
  'browser',
  'command',
  'id',
  'key',
  'main',
  'path',
  'symlink',
  'uri',
  'url',
  'when',
])

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> => {
  return typeof value === 'object' && value !== null
}

const isPlaceholder = (value: string): boolean => {
  return value.length > prefix.length + suffix.length && value.startsWith(prefix) && value.endsWith(suffix)
}

export const hasPlaceholder = (value: unknown): boolean => {
  if (typeof value === 'string') {
    return isPlaceholder(value)
  }
  if (Array.isArray(value)) {
    return value.some(hasPlaceholder)
  }
  if (isObject(value)) {
    return Object.entries(value).some(([key, child]) => !languageIndependentFields.has(key) && hasPlaceholder(child))
  }
  return false
}

// Placeholders without a message are kept, so that a missing translation is visible to the extension author.
export const replacePlaceholders = <T>(value: T, getMessage: (key: string) => string | undefined): T => {
  if (typeof value === 'string') {
    return isPlaceholder(value) ? ((getMessage(value.slice(prefix.length, -suffix.length)) ?? value) as T) : value
  }
  if (Array.isArray(value)) {
    return value.map((child) => replacePlaceholders(child, getMessage)) as T
  }
  if (isObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, languageIndependentFields.has(key) ? child : replacePlaceholders(child, getMessage)]),
    ) as T
  }
  return value
}
