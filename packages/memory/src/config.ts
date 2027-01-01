import { join } from 'node:path'
import { root } from './root.ts'

// Application language routing and generated tokenizer URLs: Linux CI 608,904 -> 617,296 bytes (+1.38%).
// Scoped hover and Code Lens routing: 619,804 -> 621,872 bytes (+0.33%).
// Typed registry calls: macOS PR CI 622,660 -> 623,532 bytes (+0.14%).
// Settling status bar queries of removed runtimes: macOS PR CI 623,532 -> 624,416 bytes (+0.14%).
// Detecting extensions installed by other processes (etag check): macOS PR CI 624,416 -> 626,368 bytes (+0.31%).
// Resolving the disabled extensions file location once per connection: Linux 626,536 -> 626,876 bytes (+0.05%); macOS PR CI runs ~72 bytes higher.
// Routing extension browser views to the embeds worker: Linux 626,932 -> 627,052 bytes (+0.02%); macOS PR CI runs ~72 bytes higher.
// Localizing extension manifests: Linux 627,052 -> 631,388 bytes (+0.69%), code size only; macOS PR CI runs ~72 bytes higher.
// Executing file rename providers: Linux 631,388 -> 632,688 bytes (+0.21%), code size only; macOS PR CI runs ~72 bytes higher.
// Forwarding extension output channel changes: Linux 632,688 -> 634,288 bytes (+0.25%), code size only; macOS PR CI runs ~72 bytes higher.
// Deduplicating contributed extensions by id: Linux 634,288 -> 634,684 bytes (+0.06%); macOS PR CI 634,756 bytes (macOS runs ~72 bytes higher).
// Removing web extensions by uri: Linux 634,684 -> 637,564 bytes (+0.45%), code size only; macOS PR CI runs ~72 bytes higher.
// Caching the disabled extensions file: Linux 637,564 -> 640,828 bytes (+0.51%), code size only; macOS PR CI 640,900 bytes.
// Disposing unused extensions: Linux 640,828 -> 645,760 bytes (+0.77%), code size only; macOS PR CI 645,832 bytes.
export const threshold = 646_100

export const workerPath = join(root, '.tmp/dist/dist/extensionManagementWorkerMain.js')

export const playwrightPath = new URL('../../../node_modules/playwright/index.mjs', import.meta.url).toString()
