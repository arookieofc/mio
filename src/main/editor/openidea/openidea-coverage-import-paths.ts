import { lstat } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  isWindowsAbsolutePathLike,
  normalizeRuntimePathForComparison,
  normalizeRuntimePathSeparators,
  relativePathInsideRoot
} from '../../../shared/file-access/cross-platform-path'

const windowsReserved =
  /^(?:con|prn|aux|nul|com[1-9\u00b9\u00b2\u00b3]|lpt[1-9\u00b9\u00b2\u00b3])(?:[. ]|$)/iu

function hasControlOrColon(segment: string): boolean {
  for (let index = 0; index < segment.length; index++) {
    const code = segment.charCodeAt(index)
    if (code < 32 || code === 127 || code === 58) {
      return true
    }
  }
  return false
}

function safeParts(rawPath: string): string[] | null {
  const path = normalizeRuntimePathSeparators(rawPath).replace(/^(?:\.\/)+/u, '')
  const parts = path.split('/')
  if (
    path.length > 4096 ||
    parts.length > 32 ||
    parts.some(
      (part) =>
        !part ||
        part === '.' ||
        part === '..' ||
        part.toLowerCase() === '.git' ||
        hasControlOrColon(part) ||
        windowsReserved.test(part) ||
        /[. ]$/u.test(part)
    )
  ) {
    return null
  }
  return parts
}

function removePrefix(rawPath: string, prefix: string): string | null {
  const path = normalizeRuntimePathSeparators(rawPath)
  const folder = normalizeRuntimePathSeparators(prefix).replace(/\/+$/u, '')
  const boundary = `${folder}/`
  const insensitive = isWindowsAbsolutePathLike(folder)
  return (
    insensitive ? path.toLowerCase().startsWith(boundary.toLowerCase()) : path.startsWith(boundary)
  )
    ? path.slice(boundary.length)
    : null
}

export function coverageArtifactPaths(root: string, sourcePrefix?: string) {
  const status = new Map<string, ReturnType<typeof lstat>>()
  async function existingFile(input: string): Promise<string | null> {
    const parts = safeParts(input)
    if (!parts) {
      return null
    }
    let path = root
    for (const [index, part] of parts.entries()) {
      path = resolve(path, part)
      const key = normalizeRuntimePathForComparison(path)
      let pending = status.get(key)
      if (!pending) {
        pending = lstat(path)
        if (status.size < 16_000) {
          status.set(key, pending)
        }
      }
      const entry = await pending.catch(() => null)
      if (
        entry?.isSymbolicLink() ||
        !(index === parts.length - 1 ? entry?.isFile() : entry?.isDirectory())
      ) {
        return null
      }
    }
    return parts.join('/')
  }

  return {
    existingFile,
    sourceFile: (reported: string) => {
      const path = normalizeRuntimePathSeparators(reported)
      const relative =
        relativePathInsideRoot(root, path) ??
        (sourcePrefix ? removePrefix(path, sourcePrefix) : null) ??
        path
      return existingFile(relative)
    }
  }
}
