// A speech model's state as the files on disk prove it: cloud models are credentials only;
// local ones are ready, updatable from legacy files, or absent.
import type { SpeechModelProvider, SpeechModelState } from '../../shared/speech/speech-types'
import { speechModelDownload } from './speech-vad-model'
import { hasSpeechModelFiles } from './speech-model-files'

export type SpeechModelStateReadHost = {
  hasCloudCredentials(provider: SpeechModelProvider): Promise<boolean>
  getModelDir(modelId: string): string
}

export async function readSpeechModelState(
  host: SpeechModelStateReadHost,
  modelId: string,
  pathExists: (path: string) => Promise<boolean>
): Promise<SpeechModelState> {
  const manifest = speechModelDownload(modelId)
  if (!manifest) {
    return { id: modelId, status: 'error', error: 'Unknown model' }
  }
  if (manifest.provider !== 'local') {
    const ready = await host.hasCloudCredentials(manifest.provider)
    return { id: modelId, status: ready ? 'ready' : 'not-downloaded' }
  }
  const modelDir = host.getModelDir(modelId)
  const modelDirExists = await pathExists(modelDir)
  if (modelDirExists && (await hasSpeechModelFiles(manifest.downloadFiles, modelDir))) {
    return { id: modelId, status: 'ready' }
  }
  if (modelDirExists && (await hasSpeechModelFiles(manifest.legacyDownloadFiles, modelDir))) {
    return { id: modelId, status: 'not-downloaded', needsUpdate: true }
  }
  return { id: modelId, status: 'not-downloaded' }
}
