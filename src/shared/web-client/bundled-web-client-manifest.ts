import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDefinitiveAbsence } from '../errors/definitive-filesystem-absence'

export const WEB_CLIENT_FILES_FILENAME = '.mio-web-client-files.json'

/** Limits HTTP access when desktop and browser assets share one installed directory. */
export function readBundledWebClientFiles(root: string): ReadonlySet<string> | undefined {
  const manifestPath = join(root, WEB_CLIENT_FILES_FILENAME)
  let raw: string
  try {
    raw = readFileSync(manifestPath, 'utf8')
  } catch (error) {
    if (isDefinitiveAbsence(error)) {
      return undefined
    }
    throw error
  }
  const files: unknown = JSON.parse(raw)
  if (
    !Array.isArray(files) ||
    !files.every(
      (file): file is string =>
        typeof file === 'string' &&
        (file === 'web-index.html' || /^(?:assets|cmaps|standard_fonts|wasm)\//.test(file)) &&
        !file.includes('\\') &&
        !file.includes('\0') &&
        file.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..') &&
        !file.endsWith('.map')
    ) ||
    !files.includes('web-index.html')
  ) {
    throw new Error('Invalid bundled web client file manifest')
  }
  return new Set(files)
}
