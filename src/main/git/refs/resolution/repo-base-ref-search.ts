import type { BaseRefSearchResult } from '../../../../shared/repository/repo-types'
import {
  clampRepoSearchRefsScanLimit,
  REPO_SEARCH_REFS_DEFAULT_LIMIT,
  isRepoSearchRefsRequestLimit
} from '../../../../shared/git/refs/repo-search-limits'
import { searchBranchRefSnapshot } from '../snapshot/branch-ref-snapshot'
import { searchLegacyBaseRefDetails } from './repo-legacy-ref-search'
import type { LocalGitExecOptions } from './repo-default-base-ref'

export async function searchBaseRefDetails(
  path: string,
  query: string,
  limit = REPO_SEARCH_REFS_DEFAULT_LIMIT,
  includeQualifiedRefs = true,
  git: LocalGitExecOptions = {}
): Promise<BaseRefSearchResult[]> {
  if (!isRepoSearchRefsRequestLimit(limit)) {
    return []
  }
  if (!includeQualifiedRefs) {
    return searchLegacyBaseRefDetails(path, query, limit, git)
  }
  try {
    return await searchBranchRefSnapshot(path, query, clampRepoSearchRefsScanLimit(limit), git)
  } catch (err) {
    console.warn('[searchBaseRefs] branch snapshot failed', { path, err })
    return []
  }
}
