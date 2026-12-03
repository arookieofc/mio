import { realpath } from 'node:fs/promises'
import { isAbsolute, relative, resolve, sep } from 'node:path'

export async function canonicalProjectPath(
  root: string,
  input: string,
  allowRoot = false
): Promise<string> {
  const file = await realpath(resolve(root, input))
  const within = relative(root, file)
  if (
    (!within && !allowRoot) ||
    within === '..' ||
    within.startsWith(`..${sep}`) ||
    isAbsolute(within)
  ) {
    throw new Error('File is outside the IDE project')
  }
  return file
}
