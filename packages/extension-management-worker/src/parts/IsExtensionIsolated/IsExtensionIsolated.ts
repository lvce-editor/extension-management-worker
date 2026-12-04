export const isExtensionIsolated = (extension: unknown): boolean => {
  return (extension as { readonly isolated?: boolean } | null | undefined)?.isolated === true
}
