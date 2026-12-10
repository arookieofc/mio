import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { isKeybindingActionId } from '../../../shared/keybindings/definitions'
import type { KeybindingOverrides, KeybindingPlatform } from '../../../shared/keybindings/types'
import type { OrcaImportClientKeybindings } from '../../../shared/orca-import/orca-import-types'

const PLATFORMS: readonly KeybindingPlatform[] = ['darwin', 'linux', 'win32']

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function extractOverrides(value: unknown): KeybindingOverrides {
  if (!isJsonObject(value)) {
    return {}
  }
  const result: KeybindingOverrides = {}
  for (const [actionId, raw] of Object.entries(value)) {
    if (!isKeybindingActionId(actionId)) {
      continue
    }
    if (Array.isArray(raw) && raw.every((entry) => typeof entry === 'string')) {
      result[actionId] = raw
    } else if (typeof raw === 'string') {
      result[actionId] = [raw]
    }
  }
  return result
}

export async function mergeOrcaKeybindingsIntoMioFile(
  homeDir: string,
  imported: OrcaImportClientKeybindings
): Promise<OrcaImportClientKeybindings> {
  const targetPath = join(homeDir, '.mio', 'keybindings.json')
  let existingDoc: Record<string, unknown> = {}
  try {
    const raw = await readFile(targetPath, 'utf8')
    const parsed: unknown = JSON.parse(raw)
    if (isJsonObject(parsed)) {
      existingDoc = parsed
    }
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code !== 'ENOENT' &&
      error.code !== 'ENOTDIR'
    ) {
      throw error
    }
  }

  const mergedCommon: KeybindingOverrides = {
    ...extractOverrides(existingDoc.keybindings),
    ...imported.keybindings
  }
  const existingPlatforms = isJsonObject(existingDoc.platforms) ? existingDoc.platforms : {}
  const nextPlatforms: Partial<Record<KeybindingPlatform, KeybindingOverrides>> = {}
  for (const platform of PLATFORMS) {
    nextPlatforms[platform] = {
      ...extractOverrides(existingPlatforms[platform]),
      ...imported.platforms[platform]
    }
  }

  const nextDoc = {
    ...existingDoc,
    version: 1,
    keybindings: mergedCommon,
    platforms: nextPlatforms
  }

  await mkdir(dirname(targetPath), { recursive: true })
  const tempPath = `${targetPath}.${randomUUID()}.tmp`
  try {
    await writeFile(tempPath, `${JSON.stringify(nextDoc, null, 2)}\n`, 'utf8')
    await rename(tempPath, targetPath)
  } catch (error) {
    await unlink(tempPath).catch(() => {})
    throw error
  }

  return {
    version: 1,
    keybindings: mergedCommon,
    platforms: nextPlatforms
  }
}
