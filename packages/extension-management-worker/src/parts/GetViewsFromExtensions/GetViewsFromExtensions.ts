import type { ExtensionManifest } from '../GetViewsTypes/GetViewsTypes.ts'
import type { toView } from '../ToView/ToView.ts'
import { getExtensionViews } from '../GetExtensionViews/GetExtensionViews.ts'
import { shouldLoadViews } from '../ShouldLoadViews/ShouldLoadViews.ts'

export const getViewsFromExtensions = (
  extensions: readonly ExtensionManifest[],
  assetDir: string,
  platform: number,
): readonly ReturnType<typeof toView>[] => {
  const matchingExtensions = extensions.filter(shouldLoadViews)
  return matchingExtensions.flatMap((extension) => getExtensionViews(extension, assetDir, platform))
}
