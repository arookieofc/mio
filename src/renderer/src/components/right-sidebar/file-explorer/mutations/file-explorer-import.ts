import { toast } from 'sonner'
import { translate as t } from '@/i18n/i18n'
import {
  describeSharedDropFailureReason,
  describeSharedDropSkipReason
} from '@/lib/files/drop/drop-skip-reason-copy'
import { importExternalPathsToRuntime } from '@/runtime/files/imports/runtime-file-import-client'
import type { ImportItemResult } from '../../../../../../shared/file-import/filesystem-import-result'
import type { FileExplorerOperationGuard } from '../navigation/file-explorer-operation-owner'

export type FileExplorerImportTarget = {
  worktreeId: string
  worktreePath: string
  destinationDir: string
  guard: FileExplorerOperationGuard
}

export async function importFileExplorerPaths(
  { worktreeId, worktreePath, destinationDir, guard }: FileExplorerImportTarget,
  paths: string[]
): Promise<ImportItemResult[]> {
  const route = guard.assertCurrent()
  const { results } = await importExternalPathsToRuntime(
    { ...route, worktreeId, worktreePath },
    paths,
    destinationDir,
    { assertCurrent: guard.assertCurrent }
  )
  return results
}

export function reportFileExplorerImportProblems(results: ImportItemResult[]): void {
  const failed = results.filter((result) => result.status === 'failed')
  const skipped = results.filter((result) => result.status === 'skipped')
  if (failed.length > 0) {
    toast.error(
      t(
        'auto.components.right.sidebar.useFileExplorerImport.importFailedCount',
        'Failed to import {{count}} files.',
        {
          count: failed.length,
          defaultValue_one: 'Failed to import {{count}} file.'
        }
      ),
      { description: describeSharedDropFailureReason(failed) }
    )
  }
  if (skipped.length > 0) {
    toast.warning(
      t(
        'auto.components.right.sidebar.useFileExplorerImport.importSkippedCount',
        'Skipped {{count}} files.',
        {
          count: skipped.length,
          defaultValue_one: 'Skipped {{count}} file.'
        }
      ),
      { description: describeSharedDropSkipReason(skipped) }
    )
  }
}
