import { normalizeGitGraphFilters } from '../../../shared/git/history/git-graph-filters'
import type { PersistedState } from '../../../shared/mio-profiles/persisted-state-types'
import { getDefaultUIState } from '../../../shared/mio-profiles/constants'
import { normalizeFeatureTipIds } from '../../../shared/feature-education/feature-tips'
import { normalizeContextualTourIds } from '../../../shared/feature-education/contextual-tours/contextual-tours'
import { normalizeFeatureInteractions } from '../../../shared/feature-education/interactions/feature-interactions'
import {
  normalizePersistedUIFields,
  normalizeRightSidebarExplorerView,
  normalizeRightSidebarTab
} from './ui-selection-normalization'
import { stripMainOwnedTelemetryMarkerFromUI } from './ui-interaction-merge'

export function getPersistedUI(
  state: PersistedState,
  activeView: PersistedState['ui']['activeView']
): PersistedState['ui'] {
  const uiState = stripMainOwnedTelemetryMarkerFromUI(state.ui)
  return {
    ...getDefaultUIState(),
    ...uiState,
    ...normalizePersistedUIFields(state.ui),
    rightSidebarTab: normalizeRightSidebarTab(state.ui?.rightSidebarTab),
    rightSidebarExplorerView: normalizeRightSidebarExplorerView(
      state.ui?.rightSidebarExplorerView,
      state.ui?.rightSidebarTab
    ),
    showAgentModels: state.ui?.showAgentModels !== false,
    statusBarCompactChangeNoticeDismissed:
      state.ui?.statusBarCompactChangeNoticeDismissed !== false,
    trayMinimizeNoticeShown: state.ui?.trayMinimizeNoticeShown === true,
    osc52ClipboardDefaultOnNoticePending: state.ui?.osc52ClipboardDefaultOnNoticePending === true,
    gitGraphFiltersByWorktree: normalizeGitGraphFilters(state.ui?.gitGraphFiltersByWorktree),
    featureTipsSeenIds: normalizeFeatureTipIds(state.ui?.featureTipsSeenIds),
    contextualToursSeenIds: normalizeContextualTourIds(state.ui?.contextualToursSeenIds),
    featureInteractions: normalizeFeatureInteractions(state.ui?.featureInteractions),
    activeView: activeView
  }
}
