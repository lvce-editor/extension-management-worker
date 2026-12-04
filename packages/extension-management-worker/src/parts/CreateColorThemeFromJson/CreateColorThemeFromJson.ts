import * as Character from '../Character/Character.ts'
import * as Logger from '../Logger/Logger.ts'

type ThemeColors = Readonly<Record<string, string>>

interface TokenColor {
  readonly foreground: string
  readonly name: string
}

export interface ColorThemeJson {
  readonly colors?: ThemeColors
  readonly tokenColors?: readonly TokenColor[]
}

const toColorRule = ([key, value]: readonly [string, string]) => {
  return `  --${key}: ${value};`
}

const toTokenColorRule = (tokenColor: TokenColor) => {
  return `.${tokenColor.name} { color: ${tokenColor.foreground} }`
}

const addFallbackColors = (colors: ThemeColors) => {
  const newColors = { ...colors }
  if (!newColors.ActivityBarInactiveForeground) {
    // TODO don't assign, avoid mutation
    newColors.ActivityBarInactiveForeground = newColors.ActivityBarForeground
  }
  newColors.CssVariableName ||= colors.VariableName
  return newColors
}

export const createColorThemeFromJson = (colorThemeId: string, colorThemeJson: unknown) => {
  if (!colorThemeJson) {
    Logger.warn(`color theme json for "${colorThemeId}" is empty: "${colorThemeJson}"`)
    return ''
  }
  if (typeof colorThemeJson !== 'object') {
    const value = typeof colorThemeJson === 'function' ? Function.prototype.toString.call(colorThemeJson) : (colorThemeJson as string)
    Logger.warn(`color theme json for "${colorThemeId}" cannot be converted to css: "${value}"`)
    return ''
  }
  if (Array.isArray(colorThemeJson)) {
    Logger.warn(`color theme json for "${colorThemeId}" cannot be converted to css, it must be of type object but was of type array`)
    return ''
  }
  const { colors, tokenColors } = colorThemeJson as ColorThemeJson
  if (!colors) {
    return ''
  }
  const newColors = addFallbackColors(colors)
  const colorRules = Object.entries(newColors).map(toColorRule)
  const tokenColorRules = (tokenColors || []).map(toTokenColorRule)
  const extraRules: string[] = []
  if (colors.ContrastBorder) {
    extraRules.push(
      `#ActivityBar, #SideBar {
  border-left: 1px solid var(--ContrastBorder);
}`,
      `#Panel {
  border-top: 1px solid var(--ContrastBorder);
}`,
      `#StatusBar {
  border-top: 1px solid var(--ContrastBorder);
}`,
      `.ActivityBarItemBadge {
  border: 1px solid var(--ContrastBorder);
}`,
      `#QuickPick {
  border: 1px solid var(--ContrastBorder);
}`,
    )
  }
  const colorThemeCss = `:root {\n${colorRules.join(Character.NewLine)}\n}\n\n${tokenColorRules.join(Character.NewLine)}\n\n${extraRules.join(
    Character.NewLine,
  )}`
  return colorThemeCss
}

// for (let i = 0; i < 10000; i++) {
//   createColorThemeFromJson({
//     type: 'dark',
//     colors: {
//       ActivityBarBackground: 'rgb(40, 46, 47)',
//       ActivityBarForeground: '#878f8c',
//       ActivityBarActiveBackground: '#1f2727',

//       EditorBackGround: '#1e2324',
//       EditorScrollBarBackground: 'rgba(57, 71, 71, 0.6)',
//       EditorCursorBackground: '#a8df5a',

//       ListActiveSelectionBackground: '#515f59',
//       ListActiveSelectionForeground: '#ffffff',
//       ListHoverBackground: '#405c5033',
//       ListHoverForeground: '#e0e0e0',
//       ListInactiveSelectionBackground: '#3b474280',

//       MainBackground: '#1e2324',

//       PanelBackground: '#1b2020',
//       PanelBorderTopColor: 'rgba(128, 128, 128, 0.35)',

//       SideBarBackground: '#1b2020',

//       StatusBarBackground: 'rgb(40, 46, 47)',
//       StatusBarBorderTopColor: '#222222',

//       TabActiveBackground: '#24292a',
//       TabInactiveBackground: '#282e2f',

//       TitleBarBackground: 'rgb(40, 46, 47)',
//       TitleBarBorderBottomColor: '#222',
//       TitleBarColor: '#cccccc',
//       TitleBarColorInactive: 'rgba(204, 204, 204, 0.6)',
//     },
//   }) //?.
// }
