import type { ColorThemeJson } from '../CreateColorThemeFromJson/CreateColorThemeFromJson.ts'
import * as GetColorThemeJsonCached from '../GetColorThemeJsonCached/GetColorThemeJsonCached.ts'
import * as GetJson from '../GetJson/GetJson.ts'

const getColorThemeUrlWeb = (assetDir: string, colorThemeId: string) => {
  return `${assetDir}/extensions/builtin.theme-${colorThemeId}/color-theme.json`
}

export const getColorThemeJson = (colorThemeId: string, assetDir: string, forceReload = false) => {
  const url = getColorThemeUrlWeb(assetDir, colorThemeId)
  return getJsonCached(url, forceReload)
}

const getJsonCached = async (url: string, forceReload: boolean): Promise<ColorThemeJson> => {
  try {
    const response = await fetch(url, { method: 'HEAD' })
    if (!response.ok) {
      return await GetJson.getJson<ColorThemeJson>(url)
    }
    const etag = response.headers.get('etag')
    if (!etag) {
      return await GetJson.getJson<ColorThemeJson>(url)
    }
    return await GetColorThemeJsonCached.getColorThemeJsonCached(url, etag, () => GetJson.getJson<ColorThemeJson>(url), forceReload)
  } catch {
    return GetJson.getJson<ColorThemeJson>(url)
  }
}
