import { rm } from 'node:fs/promises'

export async function removeModelDownloadStaging(
  stagingDir: string,
  legacyArchivePath: string
): Promise<void> {
  for (const path of [stagingDir, legacyArchivePath]) {
    try {
      await rm(path, { recursive: true, force: true })
    } catch {
      // best-effort
    }
  }
}
