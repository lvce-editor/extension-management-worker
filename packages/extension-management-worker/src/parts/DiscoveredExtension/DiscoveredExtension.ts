import type { ExtensionManifest } from '../GetViewsTypes/GetViewsTypes.ts'

export interface DiscoveredExtension extends Omit<ExtensionManifest, 'applicationGeneration' | 'applicationId'> {
  readonly activation?: readonly string[]
  readonly activationEvents?: readonly string[]
  readonly applicationGeneration?: number | undefined
  readonly applicationId?: string | undefined
  readonly colorThemes?: readonly { readonly id: string; readonly path?: string }[]
  readonly commands?: readonly { readonly id: string; readonly internal?: boolean }[]
  readonly compatibility?: { readonly web?: boolean }
  readonly disabled?: boolean
  readonly isolated?: boolean
  readonly outputChannels?: readonly { readonly id: string; readonly label?: string; readonly parseLinks?: boolean }[]
  readonly [field: string]: unknown
  readonly rpc?: readonly ExtensionRpcDeclaration[]
  readonly statusBarItems?: readonly unknown[]
  readonly workspaceTransport?: { readonly command?: string; readonly requestCommand?: string; readonly scheme: string }
}

export interface ExtensionRpcDeclaration {
  readonly contentSecurityPolicy?: readonly string[]
  readonly id: string
  readonly name?: string
  readonly onRemote?: 'runOnRemote'
  readonly [field: string]: unknown
  readonly traceId?: string
  readonly type: string
  readonly url: string
}
