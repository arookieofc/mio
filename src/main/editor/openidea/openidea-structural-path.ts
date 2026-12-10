import { lstat } from 'node:fs/promises'
import { relative, resolve, sep } from 'node:path'
import { normalizeRuntimeRelativePath } from '../../runtime/files/paths/runtime-relative-paths'
import { canonicalProjectPath } from './openidea-project-path'

export async function resolveStructuralPath(root: string, relativePath: string, directory = false) {
  const path = resolve(root, normalizeRuntimeRelativePath(relativePath, root))
  const actual = await canonicalProjectPath(root, path)
  if (
    relative(path, actual) ||
    relative(root, actual)
      .split(sep)
      .some((part) => part.toLowerCase() === '.git')
  ) {
    throw new Error('The structural search path refers to a linked or protected location.')
  }
  const info = await lstat(actual)
  if (directory ? !info.isDirectory() : !info.isFile() || info.size > 1_000_000) {
    throw new Error('The structural search location is not available for this operation.')
  }
  return actual
}
