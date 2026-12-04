import { join } from 'node:path'
import { root } from './root.ts'

// Application language routing and generated tokenizer URLs: Linux CI 608,904 -> 617,296 bytes (+1.38%).
// Scoped hover and Code Lens routing: 619,804 -> 621,872 bytes (+0.33%).
// Typed registry calls: macOS PR CI 622,660 -> 623,532 bytes (+0.14%).
export const threshold = 623_850

export const workerPath = join(root, '.tmp/dist/dist/extensionManagementWorkerMain.js')

export const playwrightPath = new URL('../../../node_modules/playwright/index.mjs', import.meta.url).toString()
