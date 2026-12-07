import '../../../../shared/execution-host/execution-host'
import '../../../workspaces/execution-host/project-runtime-git-options'
import '../../../../shared/repository/repo-kind'
import '../../../git/repository-git-cause'
import '../../../workspaces/catalog/repo-worktrees'
import '../removal/registered-worktree-roots-cache'
import { bumpLocalWorktreeScanGeneration } from '../../../workspaces/catalog/local-worktree-scan-generation'
import '../../../workspaces/catalog/worktree-lineage-pruning'
import { requireLocalWorktreeMetadataPrune } from '../../../workspaces/catalog/local-worktree-metadata-prune-gate'
import './authoritative-local-worktree-metadata-pruning'
import '../../../wsl/filesystem/wsl-unc-access-gate'
import { invalidateWorktreeCatalogForRepo } from '../../../workspaces/catalog/repo-worktree-catalog-owner'
import '../../../runtime/workspaces/catalog/runtime-worktree-scan-cache'
import '../../../runtime/workspaces/catalog/repo-worktree-admin-fingerprint'
import './worktree-catalog-observation-hygiene'

export function invalidateDetectedWorktreeScanCache(repoId: string): void {
  bumpLocalWorktreeScanGeneration(repoId)
  requireLocalWorktreeMetadataPrune(repoId)
  invalidateWorktreeCatalogForRepo(repoId)
}
