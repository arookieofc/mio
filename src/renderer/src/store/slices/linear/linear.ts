import type { StateCreator } from 'zustand'
import type { AppState } from '../../types'
import { createLinearConnectionActions } from './linear-slice-connection-actions'
import {
  createLinearCustomViewIssueActions,
  createLinearProjectIssueActions
} from './linear-entity-issue-actions'
import { createLinearInvalidationActions } from './linear-invalidation-actions'
import { createLinearIssueCacheActions } from './linear-issue-cache-actions'
import { createLinearIssueDetailActions } from './linear-issue-detail-actions'
import { createLinearIssueListActions } from './linear-issue-list-actions'
import { createLinearProjectAndViewDetailActions } from './linear-project-and-view-detail-actions'
import { createLinearProjectAndViewListActions } from './linear-project-and-view-list-actions'
import { createLinearStatusActions } from './linear-slice-status-actions'
import { createLinearTeamActions } from './linear-team-actions'
import type { LinearSlice } from './linear-slice-contract'
import { getLinearReadScope, type ResolveLinearReadScope } from './linear-slice-scope'

export const createLinearSlice: StateCreator<AppState, [], [], LinearSlice> = (set, get) => {
  const resolveScope: ResolveLinearReadScope = (sourceContext) =>
    getLinearReadScope(get().settings, sourceContext)
  return {
    linearStatus: { connected: false, viewer: null },
    linearStatusObserved: false,
    linearStatusChecked: false,
    linearStatusContextKey: null,
    linearIssueCache: {},
    linearSearchCache: {},
    linearListCache: {},
    linearTeamCache: {},
    linearProjectCache: {},
    linearProjectDetailCache: {},
    linearProjectIssueCache: {},
    linearCustomViewCache: {},
    linearCustomViewDetailCache: {},
    linearCustomViewIssueCache: {},
    linearCustomViewProjectCache: {},
    ...createLinearStatusActions(set, get),
    ...createLinearConnectionActions(set, get),
    ...createLinearIssueDetailActions(set, get),
    ...createLinearIssueCacheActions(set, get),
    ...createLinearIssueListActions(set, get),
    ...createLinearTeamActions(set, get),
    ...createLinearProjectAndViewListActions(set, get, resolveScope),
    ...createLinearProjectAndViewDetailActions(set, get, resolveScope),
    ...createLinearProjectIssueActions(set, get),
    ...createLinearCustomViewIssueActions(set, get),
    ...createLinearInvalidationActions(set, get)
  }
}
