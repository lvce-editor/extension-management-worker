import type { DiscoveredExtension } from '../DiscoveredExtension/DiscoveredExtension.ts'
const getExtensionColorThemeNames = (extension: DiscoveredExtension) => {
  if (extension.disabled) {
    return []
  }
  return extension.colorThemes || []
}

const getColorThemeId = (colorTheme: { readonly id: string }) => {
  return colorTheme.id
}

// TODO should send names to renderer worker or names with ids?
export const getColorThemeNamesFromExtensions = async (extensions: readonly DiscoveredExtension[]) => {
  const colorThemes = extensions.flatMap(getExtensionColorThemeNames)
  const colorThemeNames = colorThemes.map(getColorThemeId)
  return colorThemeNames
}
