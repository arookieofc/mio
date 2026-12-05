import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import '../../../shared/file-content/node-bounded-file-reader'
import { writeSkillStateFile } from './skill-install-provenance'
import '../filesystem/skill-install-filesystem'
import type { SkillInstallFilesystem } from '../filesystem/skill-install-filesystem'
import '../filesystem/skill-wsl-install-filesystem'

export type SkillExtractionJournalV1 = {
  schemaVersion: 1
  operation: 'extract'
  ownerToken: string
  destinationRoot: string
  extractionPath: string
  wslDistro?: string
}

function journalPath(stateDirectory: string, ownerToken: string): string {
  return join(stateDirectory, 'extraction-journals', `${ownerToken}.json`)
}

export async function beginSkillExtractionRecovery(
  stateDirectory: string,
  destinationRoot: string,
  wslDistro?: string
): Promise<SkillExtractionJournalV1> {
  const ownerToken = randomUUID()
  const journal: SkillExtractionJournalV1 = {
    schemaVersion: 1,
    operation: 'extract',
    ownerToken,
    destinationRoot,
    extractionPath: join(destinationRoot, `.mio-skill-extract-${ownerToken}`),
    ...(wslDistro ? { wslDistro } : {})
  }
  await writeSkillStateFile(journalPath(stateDirectory, ownerToken), journal)
  return journal
}

export async function finishSkillExtractionRecovery(
  stateDirectory: string,
  journal: SkillExtractionJournalV1,
  filesystem: SkillInstallFilesystem
): Promise<void> {
  await filesystem.remove(journal.extractionPath)
  await rm(journalPath(stateDirectory, journal.ownerToken), { force: true })
}
