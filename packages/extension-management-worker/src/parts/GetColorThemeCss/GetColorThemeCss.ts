import * as CreateColorThemeFromJson from '../CreateColorThemeFromJson/CreateColorThemeFromJson.ts'
import * as GetColorThemeCssCached from '../GetColorThemeCssCached/GetColorThemeCssCached.ts'
import * as GetColorThemeJson from '../GetColorThemeJson/GetColorThemeJson.ts'

export const getColorThemeCssFromJson = async (colorThemeId: string, colorThemeJson: unknown) => {
  const colorThemeCss = CreateColorThemeFromJson.createColorThemeFromJson(/* colorThemeId */ colorThemeId, /* colorThemeJson */ colorThemeJson)
  return colorThemeCss
  // TODO generate color theme from jsonc
}

const getColorThemeCssNew = async (colorThemeId: string, platform: number, assetDir?: string) => {
  const colorThemeJson = await GetColorThemeJson.getColorThemeJson(colorThemeId, platform, assetDir!)
  const colorThemeCss = await getColorThemeCssFromJson(colorThemeId, colorThemeJson)
  return colorThemeCss
}

export const getColorThemeCss = (colorThemeId: string, platform: number) => {
  return GetColorThemeCssCached.getColorThemeCssCached(colorThemeId, platform, getColorThemeCssNew)
}
