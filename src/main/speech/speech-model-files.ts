import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { SpeechModelDownloadFile } from '../../shared/speech/speech-types'

/** Whether every listed file is in `modelDir` at its expected size. */
export async function hasSpeechModelFiles(
  files: readonly SpeechModelDownloadFile[] | undefined,
  modelDir: string
): Promise<boolean> {
  if (!files) {
    return false
  }
  const results = await Promise.all(
    files.map(async ({ name, sizeBytes }) => {
      try {
        return (await stat(join(modelDir, name))).size === sizeBytes
      } catch {
        return false
      }
    })
  )
  return results.every(Boolean)
}
