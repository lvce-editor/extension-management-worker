import type { ContributedViewIframe } from '../GetViewsTypes/GetViewsTypes.ts'

interface ContributedView {
  readonly css?: string
  readonly eventListeners?: ManifestView['eventListeners']
  readonly extensionId: string
  readonly icon: string | undefined
  readonly id: string
  readonly iframe: ContributedViewIframe | undefined
  readonly kind: string
  readonly placement: 'any' | 'customLayout'
  readonly preferredLocation: 'preview' | 'secondaryPreview' | 'secondarySideBar' | 'sideBar'
  readonly selector?: readonly string[]
  readonly showSideBarHeader: boolean
  readonly title: string
  readonly type?: string
}
import type { ExtensionManifest, ManifestView } from '../GetViewsTypes/GetViewsTypes.ts'
import { getCss } from '../GetCss/GetCss.ts'
import { getIcon } from '../GetIcon/GetIcon.ts'
import { getIframe } from '../GetIframe/GetIframe.ts'
import { getExtensionId } from '../GetIsolatedExtensionHostWorkerRpc/GetIsolatedExtensionHostWorkerRpc.ts'

const getPlacement = (placement: ManifestView['placement']): 'any' | 'customLayout' => {
  return placement === 'customLayout' ? 'customLayout' : 'any'
}

const getPreferredLocation = (
  preferredLocation: ManifestView['preferredLocation'],
): 'preview' | 'secondaryPreview' | 'secondarySideBar' | 'sideBar' => {
  if (preferredLocation === 'preview' || preferredLocation === 'secondaryPreview' || preferredLocation === 'secondarySideBar') {
    return preferredLocation
  }
  return 'sideBar'
}

export const toView = (extension: ExtensionManifest, manifestView: ManifestView, assetDir: string, platform: number): ContributedView => {
  const id = manifestView.id || ''
  const css = getCss(extension, manifestView, assetDir, platform)
  const selector = Array.isArray(manifestView.selector) ? manifestView.selector.filter((item): item is string => typeof item === 'string') : undefined
  const type = typeof manifestView.type === 'string' ? manifestView.type : undefined
  return {
    ...(css && { css }),
    ...(Array.isArray(manifestView.eventListeners) && { eventListeners: manifestView.eventListeners }),
    ...(selector && { selector }),
    ...(type && { type }),
    extensionId: getExtensionId(extension),
    icon: getIcon(extension, manifestView, assetDir, platform),
    id,
    iframe: getIframe(extension, manifestView, assetDir, platform),
    kind: manifestView.kind || '',
    placement: getPlacement(manifestView.placement),
    preferredLocation: getPreferredLocation(manifestView.preferredLocation),
    showSideBarHeader: manifestView.showSideBarHeader !== false,
    title: manifestView.title || id,
  }
}
