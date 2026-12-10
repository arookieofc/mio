import type { PreloadApi } from '../../../../shared/desktop-api/api-types'
import { callRuntimeResult } from '../runtime/client/web-runtime-calls'
import { callRuntimeResultField } from '../runtime/client/web-runtime-result-field'
import { noopUnsubscribe } from './web-storage'

export function createWebSparsePresetsApi(): NonNullable<Partial<PreloadApi>['sparsePresets']> {
  return {
    list: ({ repoId }) => callRuntimeResultField('presets', 'repo.sparsePresets', { repo: repoId }),
    save: ({ repoId, id, name, directories }) =>
      callRuntimeResultField('preset', 'repo.saveSparsePreset', {
        repo: repoId,
        ...(id ? { id } : {}),
        name,
        directories
      }),
    remove: async ({ repoId, presetId }) => {
      await callRuntimeResult('repo.removeSparsePreset', { repo: repoId, presetId })
    },
    onChanged: () => noopUnsubscribe
  }
}
