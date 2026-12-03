import { join } from 'node:path'
import { hashMiodLauncher } from '../../../shared/remote-runtime/miod-distribution/miod-build-identity'
import { MIOD_LAUNCHER_FILENAME } from '../../../shared/remote-runtime/miod-distribution/miod-artifacts'

export function computeLocalMiodBuildHash(localMiodDir: string): string {
  return hashMiodLauncher(join(localMiodDir, MIOD_LAUNCHER_FILENAME))
}
