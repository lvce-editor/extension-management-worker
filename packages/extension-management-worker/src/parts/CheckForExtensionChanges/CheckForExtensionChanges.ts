import * as ExtensionsState from '../ExtensionsState/ExtensionsState.ts'
import { getExtensionsEtag } from '../GetExtensionsEtag/GetExtensionsEtag.ts'
import { invalidateExtensionsCache } from '../InvalidateExtensionsCache/InvalidateExtensionsCache.ts'

const state: { pending: Promise<boolean> | undefined } = {
  pending: undefined,
}

const isString = (value: string | undefined): value is string => {
  return typeof value === 'string'
}

const hasChanged = async (): Promise<boolean> => {
  const cachedEtags = ExtensionsState.getCachedExtensionsEtags()
  if (cachedEtags.length === 0) {
    // Nothing is cached, so the next request discovers extensions anyway.
    return false
  }
  const resolvedEtags = await Promise.all(cachedEtags)
  const knownEtags = resolvedEtags.filter(isString)
  if (knownEtags.length === 0) {
    return false
  }
  const currentEtag = await getExtensionsEtag()
  if (currentEtag === undefined) {
    return false
  }
  return knownEtags.some((etag) => etag !== currentEtag)
}

const check = async (): Promise<boolean> => {
  if (!(await hasChanged())) {
    return false
  }
  // Clears the caches synchronously; renderer notification continues in the background.
  void invalidateExtensionsCache()
  return true
}

const checkAndRelease = async (): Promise<boolean> => {
  try {
    return await check()
  } finally {
    state.pending = undefined
  }
}

// Detects extensions installed, updated or removed outside of this worker,
// for example by `lvce install` in another process. Returns true when cached
// extensions were invalidated.
export const checkForExtensionChanges = (): Promise<boolean> => {
  state.pending ||= checkAndRelease()
  return state.pending
}
