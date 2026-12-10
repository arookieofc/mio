import { translate as t } from '@/i18n/i18n'
import {
  dedupeCodeLocations,
  executeCodeNavigation,
  type CodeChooserState,
  type CodeIntelligenceState,
  type CodeNavActionParams
} from './code-intelligence-actions'
import { workspaceReferenceRelativePath } from './workspace-reference-search'
import { parseOpenIdeaLibraryPath } from '../../../../shared/editor/openidea-library-path'

const MAX_DEFINITION_TARGETS = 100
let nextDefinitionPreviewId = 0

export async function showCodeDefinitionPreview(
  params: CodeNavActionParams,
  get: () => CodeIntelligenceState,
  set: (state: Partial<CodeIntelligenceState>) => void
): Promise<void> {
  const scope = params.navigation?.definitionPreview
  if (!scope?.isCurrent()) {
    return
  }
  const claim = { id: ++nextDefinitionPreviewId, scope, loading: true }
  const pending: CodeChooserState = {
    viewId: params.navigation?.viewId,
    title: t('ideDefinitionPreview.title', 'Quick Definition'),
    symbol: params.word,
    items: [],
    source: 'lsp',
    anchor: params.anchor,
    definitionPreview: claim
  }
  set({ chooser: pending })

  try {
    const result = await executeCodeNavigation(params, 'definition')
    if (get().chooser !== pending) {
      return
    }
    if (!scope.isCurrent()) {
      set({ chooser: null })
      return
    }
    const confined =
      result?.locations.filter((location) => {
        const library = parseOpenIdeaLibraryPath(location.filePath)
        return library
          ? library.pairingRevision === scope.pairingRevision
          : Boolean(workspaceReferenceRelativePath(scope.workspace.root, location.filePath))
      }) ?? []
    const items = dedupeCodeLocations(confined)
    set({
      chooser: {
        ...pending,
        source: result?.source ?? 'lsp',
        items: items.slice(0, MAX_DEFINITION_TARGETS),
        definitionPreview: {
          ...claim,
          loading: false,
          unavailable: result === null,
          incomplete:
            result?.incomplete ||
            confined.length !== (result?.locations.length ?? 0) ||
            items.length > MAX_DEFINITION_TARGETS
        },
        openLocation: (location) => {
          if (!scope.isCurrent()) {
            get().closeChooser()
            return
          }
          const workspace = scope.workspace
          get().jumpToLocation(
            { ...location, workspace },
            { workspace, filePath: params.filePath, line: params.line, column: params.column }
          )
        }
      }
    })
  } catch (error) {
    if (get().chooser === pending) {
      get().closeChooser()
      if (scope.isCurrent()) {
        scope.restoreFocus()
        get().showStatusHint({
          text: error instanceof Error ? error.message : String(error),
          tone: 'warning',
          viewId: pending.viewId
        })
      }
    }
  }
}
