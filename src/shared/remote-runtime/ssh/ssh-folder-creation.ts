import { isWindowsAbsolutePathLike } from '../../file-access/cross-platform-path'

export type SshFolderCreation = { status: 'created' | 'exists' | 'denied' | 'failed' }

export function validSshFolderName(name: string, parent: string): boolean {
  if (
    !name.trim() ||
    name === '.' ||
    name === '..' ||
    /[\\/\r\n]/.test(name) ||
    name.includes('\0')
  ) {
    return false
  }
  return (
    !isWindowsAbsolutePathLike(parent) ||
    (!/[<>:"|?*]|[. ]$/.test(name) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))
  )
}
