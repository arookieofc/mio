import { useAppStore } from '@/store'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'

export function openProjectRuns(worktreeId: string, hostId: ExecutionHostId) {
  useAppStore.getState().openModal('project-run', { worktreeId, hostId })
}
