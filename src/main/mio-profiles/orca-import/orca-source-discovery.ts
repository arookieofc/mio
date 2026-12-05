import { join, resolve } from 'node:path'
import type { OrcaImportProfileOption } from '../../../shared/orca-import/orca-import-types'
import { readOrcaProfileStateViaWorker } from '../../foreign-sqlite-readers/orca-profile-state-client'
import type { OrcaProfileStateReadResult } from '../../foreign-sqlite-readers/orca-profile-state-result'
import {
  ORCA_JSON_FALLBACK_FILES,
  directoryHasOrcaData,
  isDirectory,
  isFile,
  readJsonObjectOrNull,
  readOrcaProfilesFromDir,
  readTextOrNull,
  realpathOrResolve
} from './orca-profile-index-discovery'
import {
  isValidCustomSourcePath,
  normalizePathKey,
  resolveContainedChild,
  resolveDefaultOrcaUserDataDirs,
  resolveOrcaKeybindingsPath,
  validateOrcaProfileId
} from './orca-source-paths'

export { resolveDefaultOrcaUserDataDirs, resolveOrcaKeybindingsPath, validateOrcaProfileId }

export type OrcaSqliteStateReader = (dbPath: string) => Promise<OrcaProfileStateReadResult>

export type OrcaSourceSnapshot = {
  found: boolean
  sourceDir: string
  defaultSourceDir: string
  isCustomSourceDir: boolean
  profiles: OrcaImportProfileOption[]
  selectedProfileId: string | null
  storageKind: 'sqlite' | 'json' | 'none'
  rawState: Record<string, unknown> | null
  keybindingsPath: string | null
  keybindingsRawText: string | null
  error?: string
}

async function resolveProfileState(options: {
  sourceDir: string
  profileId: string | null
  platform: NodeJS.Platform
  readSqliteState: OrcaSqliteStateReader
}): Promise<{
  storageKind: 'sqlite' | 'json' | 'none'
  rawState: Record<string, unknown> | null
  error?: string
}> {
  const { sourceDir, profileId, platform, readSqliteState } = options
  const profileDir = profileId
    ? resolveContainedChild(join(sourceDir, 'profiles'), profileId, platform)
    : null
  let sqliteError: string | undefined

  if (profileDir) {
    const dbPath = join(profileDir, 'profile-state.db')
    if (await isFile(dbPath)) {
      const result = await readSqliteState(dbPath)
      if (result.status === 'ok') {
        return { storageKind: 'sqlite', rawState: result.state }
      }
      if (result.status === 'failed') {
        sqliteError = result.error
      }
    }
    for (const jsonName of ORCA_JSON_FALLBACK_FILES) {
      const parsed = await readJsonObjectOrNull(join(profileDir, jsonName))
      if (parsed) {
        return { storageKind: 'json', rawState: parsed }
      }
    }
  }

  for (const rootJsonName of ORCA_JSON_FALLBACK_FILES) {
    const parsed = await readJsonObjectOrNull(join(sourceDir, rootJsonName))
    if (parsed) {
      return { storageKind: 'json', rawState: parsed }
    }
  }

  return sqliteError
    ? { storageKind: 'none', rawState: null, error: sqliteError }
    : { storageKind: 'none', rawState: null }
}

function failedSnapshot(
  base: Pick<
    OrcaSourceSnapshot,
    | 'sourceDir'
    | 'defaultSourceDir'
    | 'isCustomSourceDir'
    | 'keybindingsPath'
    | 'keybindingsRawText'
  >,
  error: string
): OrcaSourceSnapshot {
  return {
    found: false,
    ...base,
    profiles: [],
    selectedProfileId: null,
    storageKind: 'none',
    rawState: null,
    error
  }
}

export async function loadOrcaSourceSnapshot(options: {
  sourceDir?: string
  profileId?: string
  currentUserDataPath: string
  homeDir: string
  platform: NodeJS.Platform
  env: NodeJS.ProcessEnv
  readSqliteState?: OrcaSqliteStateReader
}): Promise<OrcaSourceSnapshot> {
  const { platform, homeDir, env, currentUserDataPath } = options
  const readSqliteState = options.readSqliteState ?? readOrcaProfileStateViaWorker
  const defaultDirs = resolveDefaultOrcaUserDataDirs({ platform, homeDir, env })
  const defaultSourceDir = defaultDirs[0]
  const rawKeybindingsPath = resolveOrcaKeybindingsPath(homeDir)
  const keybindingsRawText = await readTextOrNull(rawKeybindingsPath)
  const keybindingsPath = keybindingsRawText !== null ? rawKeybindingsPath : null
  const isCustomSourceDir =
    typeof options.sourceDir === 'string' && options.sourceDir.trim().length > 0

  if (options.profileId !== undefined && !validateOrcaProfileId(options.profileId)) {
    return failedSnapshot(
      {
        sourceDir: options.sourceDir?.trim() || defaultSourceDir,
        defaultSourceDir,
        isCustomSourceDir,
        keybindingsPath,
        keybindingsRawText
      },
      'Invalid Orca profile identifier.'
    )
  }

  const currentRealKey = normalizePathKey(await realpathOrResolve(currentUserDataPath), platform)
  let chosenDir: string | null = null

  if (isCustomSourceDir) {
    const requested = options.sourceDir!.trim()
    if (!isValidCustomSourcePath(requested) || !(await isDirectory(requested))) {
      return failedSnapshot(
        {
          sourceDir: requested,
          defaultSourceDir,
          isCustomSourceDir: true,
          keybindingsPath,
          keybindingsRawText
        },
        'Selected Orca data folder does not exist or is not an absolute directory path.'
      )
    }
    const requestedRealKey = normalizePathKey(await realpathOrResolve(requested), platform)
    if (requestedRealKey === currentRealKey) {
      return failedSnapshot(
        {
          sourceDir: requested,
          defaultSourceDir,
          isCustomSourceDir: true,
          keybindingsPath,
          keybindingsRawText
        },
        'Source folder cannot be the active Mio data directory.'
      )
    }
    chosenDir = resolve(requested)
  } else {
    for (const candidate of defaultDirs) {
      if (normalizePathKey(await realpathOrResolve(candidate), platform) === currentRealKey) {
        continue
      }
      if (await directoryHasOrcaData(candidate, platform)) {
        chosenDir = candidate
        break
      }
    }
  }

  const resolvedSourceDir = chosenDir ?? defaultSourceDir
  const { profiles, activeProfileId } = chosenDir
    ? await readOrcaProfilesFromDir(chosenDir, platform)
    : { profiles: [], activeProfileId: null }

  const selectedProfileId =
    options.profileId &&
    (profiles.some((p) => p.id === options.profileId) ||
      (chosenDir !== null &&
        resolveContainedChild(join(chosenDir, 'profiles'), options.profileId, platform) !== null))
      ? options.profileId
      : (activeProfileId ?? profiles[0]?.id ?? null)

  const stateResult = chosenDir
    ? await resolveProfileState({
        sourceDir: chosenDir,
        profileId: selectedProfileId,
        platform,
        readSqliteState
      })
    : { storageKind: 'none' as const, rawState: null }

  return {
    found: stateResult.rawState !== null || keybindingsRawText !== null,
    sourceDir: resolvedSourceDir,
    defaultSourceDir,
    isCustomSourceDir,
    profiles,
    selectedProfileId,
    storageKind: stateResult.storageKind,
    rawState: stateResult.rawState,
    keybindingsPath,
    keybindingsRawText,
    ...(stateResult.error ? { error: stateResult.error } : {})
  }
}
