// The ExtensionManagement.getExtension result is untyped in test-worker, so tests read its fields through this type.
export type ExtensionManifest = Readonly<Record<string, unknown>>
