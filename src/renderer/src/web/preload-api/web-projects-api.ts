import type { PreloadApi } from '../../../../shared/desktop-api/api-types'
import { callRuntimeResultField } from '../runtime/client/web-runtime-result-field'

/** Project metadata is persisted by the local miod runtime in Tauri. */
export function createWebProjectsApi(): NonNullable<Partial<PreloadApi>['projects']> {
  return {
    list: () => callRuntimeResultField('projects', 'project.list'),
    update: (args) => callRuntimeResultField('project', 'project.update', args),
    listHostSetups: () => callRuntimeResultField('setups', 'projectHostSetup.list'),
    createHostSetup: (args) => callRuntimeResultField('result', 'projectHostSetup.create', args),
    setupExistingFolder: (args) =>
      callRuntimeResultField('result', 'projectHostSetup.setupExistingFolder', args),
    updateHostSetup: (args) => callRuntimeResultField('result', 'projectHostSetup.update', args),
    deleteHostSetup: (args) => callRuntimeResultField('result', 'projectHostSetup.delete', args)
  }
}
