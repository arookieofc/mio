import { RangeSet, StateEffect, StateField, type Extension } from '@codemirror/state'
import { EditorView, GutterMarker, ViewPlugin, gutter, type ViewUpdate } from '@codemirror/view'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import { translate } from '@/i18n/i18n'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import { onRuntimeEnvironmentRevisionsPublished } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import { sha256 } from '../../../../../shared/hashing/sha256'
import {
  PROJECT_COVERAGE_SOURCE_LIMIT,
  type ProjectCoverageLine,
  type ProjectCoverageSource
} from '../../../../../shared/rpc-contract/editor/openidea-coverage'
import type { OpenIdeaRunResult } from '../../../../../shared/rpc-contract/editor/openidea-run'
import { useProjectCoverage, visibleProjectCoverage } from '../run/project-coverage-state'

class CoverageMarker extends GutterMarker {
  constructor(
    readonly covered: ProjectCoverageLine,
    readonly hasBranches: boolean
  ) {
    super()
  }

  toDOM(): HTMLElement {
    const { hits, branchesCovered, branchesTotal } = this.covered
    const mark = document.createElement('span')
    const partial = hits > 0 && branchesCovered < branchesTotal
    const state = hits === 0 ? 'missed' : partial ? 'partial' : 'covered'
    mark.className = `cm-coverage-marker cm-coverage-${state}`
    if (!hits) {
      mark.title = translate('projectCoverage.missedLine', 'Line not covered')
    } else if (!partial) {
      mark.title = translate('projectCoverage.coveredLine', 'Line covered')
    } else {
      mark.title = this.hasBranches
        ? translate('projectCoverage.partialLine', '{{covered}} of {{total}} branches covered', {
            covered: branchesCovered,
            total: branchesTotal
          })
        : translate('projectCoverage.partialBlocks', 'Line partially covered')
    }
    mark.setAttribute('aria-label', mark.title)
    return mark
  }
}

const setMarkers = StateEffect.define<RangeSet<CoverageMarker>>()
const markers = StateField.define<RangeSet<CoverageMarker>>({
  create: () => RangeSet.empty,
  update(value, transaction) {
    return (
      transaction.effects.find((effect) => effect.is(setMarkers))?.value ??
      (transaction.docChanged ? RangeSet.empty : value)
    )
  }
})

async function digest(text: string) {
  const bytes = new TextEncoder().encode(text)
  const hash = globalThis.crypto?.subtle
    ? new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes))
    : sha256(bytes)
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function projectCoverageGutter(
  filePath: string,
  workspace: EditorSourceWorkspace
): Extension {
  const relativePath = relativePathInsideRoot(workspace.root, filePath)
  if (!relativePath) {
    return []
  }
  const plugin = ViewPlugin.define((view) => {
    let selection: ReturnType<typeof visibleProjectCoverage>
    let source: ProjectCoverageSource | null = null
    let request: AbortController | undefined
    let destroyed = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const draw = () => {
      clearTimeout(timer)
      const { doc } = view.state
      const stamp = source
      if (!stamp || doc.length > PROJECT_COVERAGE_SOURCE_LIMIT) {
        return
      }
      timer = setTimeout(() => {
        void digest(doc.toString())
          .then((value) => {
            if (
              !destroyed &&
              source === stamp &&
              selection === visibleProjectCoverage(workspace) &&
              doc === view.state.doc &&
              value === stamp.digest
            ) {
              view.dispatch({
                effects: setMarkers.of(
                  RangeSet.of(
                    stamp.lines
                      .filter(({ line }) => line > 0 && line <= doc.lines)
                      .map((line) =>
                        new CoverageMarker(line, stamp.hasBranches).range(doc.line(line.line).from)
                      ),
                    true
                  )
                )
              })
            }
          })
          .catch(() => {})
      }, 100)
    }
    const refresh = () => {
      const next = visibleProjectCoverage(workspace)
      if (destroyed || selection === next) {
        return
      }
      selection = next
      request?.abort()
      source = null
      clearTimeout(timer)
      view.dispatch({ effects: setMarkers.of(RangeSet.empty) })
      if (!next?.markers) {
        return
      }
      const controller = new AbortController()
      request = controller
      void callRuntimeRpc<OpenIdeaRunResult>(
        workspace.target,
        'editor.projectRun',
        {
          worktree: toRuntimeWorktreeSelector(workspace.worktreeId),
          operation: { kind: 'coverageSource', handle: next.handle, relativePath }
        },
        {
          wake: false,
          signal: controller.signal,
          expectedEnvironmentPairingRevision: next.pairing?.revision
        }
      )
        .then((reply) => {
          if (
            !controller.signal.aborted &&
            !destroyed &&
            next === visibleProjectCoverage(workspace) &&
            reply.kind === 'coverageSource'
          ) {
            source = reply.source
            draw()
          }
        })
        .catch(() => {})
    }
    const unsubscribe = useProjectCoverage.subscribe(refresh)
    const unsubscribePairing = onRuntimeEnvironmentRevisionsPublished(refresh)
    queueMicrotask(refresh)
    return {
      update(update: ViewUpdate) {
        if (update.docChanged) {
          draw()
        }
      },
      destroy() {
        destroyed = true
        request?.abort()
        clearTimeout(timer)
        unsubscribePairing()
        unsubscribe()
      }
    }
  })
  return [
    markers,
    plugin,
    gutter({
      class: 'cm-project-coverage',
      markers: (view) => view.state.field(markers)
    }),
    EditorView.baseTheme({
      '.cm-coverage-marker': { display: 'block', width: '3px', height: '100%' },
      '.cm-coverage-covered': { backgroundColor: 'var(--status-success)' },
      '.cm-coverage-missed': { backgroundColor: 'var(--destructive)' },
      '.cm-coverage-partial': { backgroundColor: 'var(--status-warning)' }
    })
  ]
}
