import { lstat, readdir, readFile, realpath } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { OrcaImportProfileOption } from '../../../shared/orca-import/orca-import-types'
import { resolveContainedChild, validateOrcaProfileId } from './orca-source-paths'

const DEFAULT_PROFILE_ID = 'local-default'
export const ORCA_INDEX_FILES = ['orca-profile-index.json', 'mio-profile-index.json'] as const
export const ORCA_JSON_FALLBACK_FILES = ['orca-data.json', 'mio-data.json'] as const

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await lstat(path)).isDirectory()
  } catch {
    return false
  }
}

export async function isFile(path: string): Promise<boolean> {
  try {
    return (await lstat(path)).isFile()
  } catch {
    return false
  }
}

export async function readTextOrNull(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return null
  }
}

export async function realpathOrResolve(path: string): Promise<string> {
  try {
    return await realpath(path)
  } catch {
    return resolve(path)
  }
}

export async function readJsonObjectOrNull(path: string): Promise<Record<string, unknown> | null> {
  const text = await readTextOrNull(path)
  if (text === null) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(text)
    return isRecordValue(parsed) ? parsed : null
  } catch {
    return null
  }
}

export async function readOrcaProfilesFromDir(
  sourceDir: string,
  platform: NodeJS.Platform
): Promise<{ profiles: OrcaImportProfileOption[]; activeProfileId: string | null }> {
  for (const indexFile of ORCA_INDEX_FILES) {
    const parsed = await readJsonObjectOrNull(join(sourceDir, indexFile))
    if (!parsed || !Array.isArray(parsed.profiles)) {
      continue
    }
    const activeRaw = typeof parsed.activeProfileId === 'string' ? parsed.activeProfileId : null
    const profiles: OrcaImportProfileOption[] = []
    for (const item of parsed.profiles) {
      if (!isRecordValue(item) || typeof item.id !== 'string' || !validateOrcaProfileId(item.id)) {
        continue
      }
      const label =
        typeof item.name === 'string' && item.name.trim().length > 0 ? item.name.trim() : item.id
      profiles.push({ id: item.id, label, isActive: activeRaw === item.id })
    }
    if (profiles.length > 0) {
      return {
        profiles,
        activeProfileId:
          activeRaw && profiles.some((profile) => profile.id === activeRaw)
            ? activeRaw
            : profiles[0].id
      }
    }
  }

  const profilesDir = join(sourceDir, 'profiles')
  const discovered: OrcaImportProfileOption[] = []
  if (await isDirectory(profilesDir)) {
    const entries = await readdir(profilesDir, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue
      }
      const profileDir = resolveContainedChild(profilesDir, entry.name, platform)
      if (!profileDir) {
        continue
      }
      const hasState =
        (await isFile(join(profileDir, 'profile-state.db'))) ||
        (await isFile(join(profileDir, 'orca-data.json'))) ||
        (await isFile(join(profileDir, 'mio-data.json')))
      if (hasState) {
        discovered.push({
          id: entry.name,
          label: entry.name === DEFAULT_PROFILE_ID ? 'Default' : entry.name,
          isActive: entry.name === DEFAULT_PROFILE_ID
        })
      }
    }
  }
  const active = discovered.find((p) => p.isActive)?.id ?? discovered[0]?.id ?? null
  return { profiles: discovered, activeProfileId: active }
}

export async function directoryHasOrcaData(
  candidate: string,
  platform: NodeJS.Platform
): Promise<boolean> {
  if (!(await isDirectory(candidate))) {
    return false
  }
  for (const fileName of [...ORCA_INDEX_FILES, ...ORCA_JSON_FALLBACK_FILES]) {
    if (await isFile(join(candidate, fileName))) {
      return true
    }
  }
  const { profiles } = await readOrcaProfilesFromDir(candidate, platform)
  return profiles.length > 0
}
