import { isAbsolute, join, resolve, sep } from 'node:path'

const PROFILE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

export function resolveDefaultOrcaUserDataDirs(options: {
  platform: NodeJS.Platform
  homeDir: string
  env: NodeJS.ProcessEnv
}): string[] {
  const { platform, homeDir, env } = options
  if (platform === 'win32') {
    const appData = env.APPDATA || join(homeDir, 'AppData', 'Roaming')
    return [join(appData, 'orca'), join(appData, 'ADE')]
  }
  if (platform === 'darwin') {
    return [
      join(homeDir, 'Library', 'Application Support', 'Orca'),
      join(homeDir, 'Library', 'Application Support', 'orca')
    ]
  }
  const xdgConfig = env.XDG_CONFIG_HOME || join(homeDir, '.config')
  return [join(xdgConfig, 'orca'), join(xdgConfig, 'ADE')]
}

export function resolveOrcaKeybindingsPath(homeDir: string): string {
  return join(homeDir, '.orca', 'keybindings.json')
}

export function validateOrcaProfileId(profileId: string): boolean {
  if (!profileId || profileId === '.' || profileId === '..' || profileId.includes('..')) {
    return false
  }
  if (profileId.includes('/') || profileId.includes('\\')) {
    return false
  }
  return PROFILE_ID_PATTERN.test(profileId)
}

export function normalizePathKey(targetPath: string, platform: NodeJS.Platform): string {
  const resolved = resolve(targetPath)
  return platform === 'win32' ? resolved.toLowerCase() : resolved
}

export function resolveContainedChild(
  parentDir: string,
  childName: string,
  platform: NodeJS.Platform
): string | null {
  if (!validateOrcaProfileId(childName)) {
    return null
  }
  const base = resolve(parentDir)
  const target = resolve(base, childName)
  const baseKey = platform === 'win32' ? base.toLowerCase() : base
  const targetKey = platform === 'win32' ? target.toLowerCase() : target
  const prefix = baseKey.endsWith(sep) ? baseKey : `${baseKey}${sep}`
  return targetKey.startsWith(prefix) ? target : null
}

export function isValidCustomSourcePath(value: string): boolean {
  const trimmed = value.trim()
  return trimmed.length > 0 && isAbsolute(trimmed)
}
