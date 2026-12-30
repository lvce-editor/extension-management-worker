import type { DiscoveredExtension } from '../DiscoveredExtension/DiscoveredExtension.ts'

// The same extension can be listed by shared process discovery and again as a web extension.
// Keep one entry per id, with the later entry replacing the earlier one (as the application overlay path does),
// so its contributed views are not registered twice. Entries without a string id are kept as they are,
// because manifests are not validated and may be null.
export const deduplicateExtensionsById = <T extends DiscoveredExtension | null | undefined>(extensions: readonly T[]): readonly T[] => {
  const result: T[] = []
  const indexById = new Map<string, number>()
  for (const extension of extensions) {
    const id = extension?.id
    if (typeof id !== 'string') {
      result.push(extension)
      continue
    }
    const index = indexById.get(id)
    if (index === undefined) {
      indexById.set(id, result.length)
      result.push(extension)
    } else {
      result[index] = extension
    }
  }
  return result
}
