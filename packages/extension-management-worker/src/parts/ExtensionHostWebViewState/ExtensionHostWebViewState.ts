const webViews: Record<string, { readonly origin: string; readonly uid: number }> = Object.create(null)

export const getWebView = (id: string): { readonly origin: string; readonly uid: number } | undefined => {
  return webViews[id]
}
