import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { getCatalogModel } from './model-catalog'
import { SILERO_VAD_MODEL, type SpeechModelDownload } from './model-download-catalog'
import type { ModelManager } from './model-manager'

/** A catalog model, or the VAD helper the model manager downloads the same way but never lists. */
export function speechModelDownload(modelId: string): SpeechModelDownload | undefined {
  return modelId === SILERO_VAD_MODEL.id ? SILERO_VAD_MODEL : getCatalogModel(modelId)
}

/** Fetch the VAD for later dictations; until it lands, offline text arrives at stop as before. */
export function downloadSileroVadInBackground(models: Pick<ModelManager, 'downloadModel'>): void {
  models.downloadModel(SILERO_VAD_MODEL.id).catch((error: unknown) => {
    console.warn('[speech] Silero VAD download failed:', error)
  })
}

// Settings never lists the VAD, so once its file is in place it stays; only a new models folder rechecks.
let verifiedVadPath: string | undefined

async function placedSileroVadPath(
  models: Pick<ModelManager, 'getModelDir'>
): Promise<string | undefined> {
  const [file] = SILERO_VAD_MODEL.downloadFiles
  const path = join(models.getModelDir(SILERO_VAD_MODEL.id), file.name)
  if (path === verifiedVadPath) {
    return path
  }
  try {
    if ((await stat(path)).size === file.sizeBytes) {
      verifiedVadPath = path
      return path
    }
  } catch {
    // Not downloaded yet, e.g. the model came before VAD support.
  }
  return undefined
}

/** Whether a model-state change for `modelId` means the Silero VAD file is now in place. */
export async function sileroVadLanded(
  models: Pick<ModelManager, 'getModelDir'>,
  modelId: string
): Promise<boolean> {
  return modelId === SILERO_VAD_MODEL.id && (await placedSileroVadPath(models)) !== undefined
}

/** The downloaded Silero VAD file; when it's missing, starts fetching it and returns undefined. */
export async function sileroVadModelPath(
  models: Pick<ModelManager, 'downloadModel' | 'getModelDir'>
): Promise<string | undefined> {
  const path = await placedSileroVadPath(models)
  if (!path) {
    downloadSileroVadInBackground(models)
  }
  return path
}
