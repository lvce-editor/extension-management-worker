import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'

/**
 * @param {string} archivePath
 * @param {string} extractionPath
 */
export const extractZip = async (archivePath, extractionPath) => {
  await mkdir(extractionPath, { recursive: true })

  if (process.platform === 'win32') {
    execFileSync('tar.exe', ['-xf', archivePath, '-C', extractionPath])
    return
  }

  execFileSync('unzip', ['-q', archivePath, '-d', extractionPath])
}
