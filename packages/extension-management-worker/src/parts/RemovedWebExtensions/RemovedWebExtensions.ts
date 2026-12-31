const uris = new Set<string>()

export const add = (uri: string): void => {
  uris.add(uri)
}

export const remove = (uri: string): void => {
  uris.delete(uri)
}

export const reset = (): void => {
  uris.clear()
}

// Requests that listed the extensions before the removal still hold the manifest.
// They must not start the runtime again.
export const assertNotRemoved = (uri: string | undefined): void => {
  if (uri !== undefined && uris.has(uri)) {
    throw new Error(`Extension was removed: ${uri}`)
  }
}
