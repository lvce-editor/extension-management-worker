export interface ExtensionEnablement {
  readonly disabledIds: readonly string[]
  readonly enabledIds: readonly string[]
}

export interface ExtensionEnablementData {
  readonly disabledExtensions?: unknown
  readonly enabledExtensions?: unknown
}

const getStringArray = (value: unknown): readonly string[] => {
  if (!Array.isArray(value)) {
    return []
  }
  return value.filter((id): id is string => typeof id === 'string')
}

export const getExtensionEnablementFromData = (data: ExtensionEnablementData | undefined): ExtensionEnablement => {
  return {
    disabledIds: getStringArray(data?.disabledExtensions),
    enabledIds: getStringArray(data?.enabledExtensions),
  }
}
