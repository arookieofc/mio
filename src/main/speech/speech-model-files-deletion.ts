// Removing a downloaded speech model's files: cancel its download first, then delete every
// spelling of its directory — current, staging, legacy and the migration source — or it resurrects.
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { getCatalogModel, isLocalSpeechModel } from './model-catalog'
import { previousSpeechModelDir } from './speech-model-dir-swap'

export type SpeechModelFilesDeletionHost = {
  readonly modelsDir: string
  readonly migrationSourceDir: string | null
  getModelDir(modelId: string): string
  getSafeModelDir(modelId: string, root: string): string
  cancelDownload(modelId: string): void
  awaitDownloadSettled(modelId: string): Promise<void>
  forgetModelState(modelId: string): void
}

export async function deleteSpeechModelFiles(
  host: SpeechModelFilesDeletionHost,
  modelId: string
): Promise<void> {
  const manifest = getCatalogModel(modelId)
  if (!manifest || !isLocalSpeechModel(manifest)) {
    throw new Error(`Model does not support deletion: ${modelId}`)
  }
  host.cancelDownload(modelId)
  // A swap already under way ignores cancel; deleting mid-swap could race its restore.
  await host.awaitDownloadSettled(modelId)
  // Remove the migration source too or next launch resurrects the model.
  const modelDirs = [host.getModelDir(modelId)]
  if (host.migrationSourceDir) {
    modelDirs.push(host.getSafeModelDir(modelId, host.migrationSourceDir))
  }
  for (const modelDir of modelDirs) {
    for (const path of [modelDir, `${modelDir}.partial`, previousSpeechModelDir(modelDir)]) {
      await rm(path, { recursive: true, force: true })
    }
  }
  await rm(join(host.modelsDir, `${modelId}.tar.bz2`), { force: true })
  host.forgetModelState(modelId)
}
