import { fileURLToPath } from 'node:url'
import { isLibraryTreeSegment } from '../../../shared/rpc-contract/editor/openidea-library-tree'

export type OpenIdeaLibrarySourceTarget = {
  title: string
  path?: string
  uri?: string
  archivePath?: string
}

export const LIBRARY_SOURCE_EXTENSION =
  /\.(?:[cm]?[jt]sx?|java|kt|kts|scala|groovy|go|rs|pyi?|rb|php|cs|fs|fsi|swift|cpp|cxx|cc|c|h|hpp|zig|lua|dart|exs?)$/i

export function isProtectedLibraryPath(path: string): boolean {
  return /(?:^|[\\/])\.(?:git|ssh|gnupg)(?:[\\/]|$)/i.test(path)
}

export function parseLibraryArchiveSource(uri: string) {
  const separator = uri.indexOf('!/')
  if (!uri.startsWith('jar:file:') || separator === -1) {
    return null
  }
  try {
    const path = fileURLToPath(uri.slice(4, separator))
    const entry = decodeURIComponent(uri.slice(separator + 2))
    if (
      !/\.(?:jar|zip)$/i.test(path) ||
      isProtectedLibraryPath(path) ||
      !entry.split('/').every(isLibraryTreeSegment) ||
      !(LIBRARY_SOURCE_EXTENSION.test(entry) || entry.endsWith('.class'))
    ) {
      return null
    }
    return { path, entry }
  } catch {
    return null
  }
}
