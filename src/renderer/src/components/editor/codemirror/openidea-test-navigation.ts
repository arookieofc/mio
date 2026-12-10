import type { EditorView } from '@codemirror/view'
import { basename, joinPath } from '@/lib/path'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import type {
  CodeLocation,
  SourcePosition
} from '@/store/code-intelligence/code-intelligence-types'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import { isWorkspaceSelected } from '@/lib/workspace/ownership/active-workspace-host'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { getRuntimeEnvironmentRegistration } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { parseTestCounterpartName } from '../../../../../shared/editor/test-counterpart-names'
import {
  splitPathSegments,
  relativePathInsideRoot
} from '../../../../../shared/file-access/cross-platform-path'
import type { OpenIdeaTestCounterparts } from '../../../../../shared/rpc-contract/editor/openidea-test-navigation'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import type { OpenIdeaRoute } from './openidea-editor-route'
import { editorOutline } from './openidea-editor-outline'
import { caretTrail, outlineSymbols } from './editor-outline-symbols'
import { rustTestModuleOffsets } from './rust-test-module-locations'

const classKinds = new Set(['class', 'interface', 'enum', 'struct', 'trait'])
const navigationTicket = new WeakMap<EditorView, object>()

function sourceLocation(view: EditorView, at: number) {
  const line = view.state.doc.lineAt(at)
  return { line: line.number, column: at - line.from + 1 }
}

function asCodeLocation(location: SourcePosition & { column: number }): CodeLocation {
  return {
    ...location,
    endLine: location.line,
    endColumn: location.column,
    preview: null,
    symbolName: null
  }
}

function testFileLocation(relativePath: string, workspace: EditorSourceWorkspace) {
  const segments = splitPathSegments(relativePath, workspace.root)
  if (!segments.length || segments.some((segment) => segment === '.' || segment === '..')) {
    return null
  }
  const filePath = joinPath(workspace.root, relativePath)
  return relativePathInsideRoot(workspace.root, filePath)
    ? asCodeLocation({ filePath, workspace, line: 1, column: 1 })
    : null
}

export function testCounterpartAction(
  view: EditorView,
  document: OpenIdeaEditorDocument,
  candidateWorkspace: EditorSourceWorkspace | undefined,
  filePath: string,
  viewId: string
) {
  const candidateName = parseTestCounterpartName(basename(filePath))
  if (
    !candidateWorkspace ||
    !candidateName ||
    !relativePathInsideRoot(candidateWorkspace.root, filePath)
  ) {
    return undefined
  }
  const workspace = candidateWorkspace
  const name = candidateName
  return () => {
    const ticket = {}
    navigationTicket.set(view, ticket)
    const { doc, selection } = view.state
    const target = workspace.target
    const environmentId = target.kind === 'environment' ? target.environmentId : undefined
    const registration = environmentId
      ? getRuntimeEnvironmentRegistration(environmentId)
      : undefined
    const owner = {
      worktreeId: workspace.worktreeId,
      executionHostId: environmentId ? toRuntimeExecutionHostId(environmentId) : ('local' as const)
    }
    const current = () =>
      navigationTicket.get(view) === ticket &&
      view.dom.isConnected &&
      view.inView &&
      view.state.doc === doc &&
      view.state.selection.eq(selection) &&
      isWorkspaceSelected(useAppStore.getState(), owner) &&
      (!environmentId ||
        (registration && getRuntimeEnvironmentRegistration(environmentId) === registration))

    const origin = { filePath, workspace, ...sourceLocation(view, selection.main.head) }
    const store = useCodeIntelligenceStore.getState()
    const inFile = name.family === 'rust' ? rustTestModuleOffsets(view.state) : []
    function hint(text: string, tone: 'info' | 'warning' = 'info') {
      if (current()) {
        store.showStatusHint({ text, tone, viewId })
      }
    }
    function open(location: CodeLocation) {
      store.closeChooser()
      if (!current()) {
        return
      }
      store.jumpToLocation(location, origin)
    }
    function present(result: OpenIdeaTestCounterparts | null, route?: OpenIdeaRoute) {
      if (!current()) {
        return
      }
      const files = (result?.files ?? [])
        .map((relativePath) => testFileLocation(relativePath, workspace))
        .filter((location) => location !== null)
      const items = [
        ...inFile.map((at) => asCodeLocation({ filePath, workspace, ...sourceLocation(view, at) })),
        ...files
      ]
      if (items.length === 0) {
        const proposal = result?.creation
        if (
          proposal &&
          route &&
          (route.testNavigationProtocol ?? 0) >= 2 &&
          result.direction === 'test' &&
          !result.indexing &&
          !result.truncated &&
          result.files.length === 0
        ) {
          const location = testFileLocation(proposal.relativePath, workspace)
          if (location) {
            store.closeChooser()
            useCodeIntelligenceStore.setState({
              testCreationRequest: {
                viewId,
                proposal,
                create: async () => {
                  if (!current()) {
                    throw new Error(
                      translate(
                        'ideTestNav.sourceChanged',
                        'The source editor changed. Find the test again.'
                      )
                    )
                  }
                  const created = await callRuntimeRpc<{ relativePath: string }>(
                    route.target,
                    'editor.createTest',
                    {
                      worktree: route.worktree,
                      relativePath: route.relativePath,
                      fingerprint: proposal.fingerprint
                    },
                    { wake: false, expectedEnvironmentPairingRevision: route.pairingRevision }
                  )
                  if (created.relativePath === proposal.relativePath && current()) {
                    open(location)
                  }
                }
              }
            })
            return
          }
        }
        if (result?.indexing) {
          hint(
            translate('ideTestNav.indexing', 'The workspace is still indexing. Try again shortly.')
          )
        } else if (!result) {
          hint(
            translate(
              'ideTestNav.unavailable',
              'Test navigation requires an updated OpenIDEA workspace host.'
            ),
            'warning'
          )
        } else {
          hint(
            result.direction === 'source'
              ? translate('ideTestNav.noSource', 'No matching source files found.')
              : translate('ideTestNav.noTest', 'No matching tests found.')
          )
        }
        return
      }
      if (items.length === 1 && !result?.indexing && !result?.truncated) {
        open(items[0])
        return
      }
      if (result?.indexing) {
        hint(
          translate('ideTestNav.indexing', 'The workspace is still indexing. Try again shortly.')
        )
      } else if (result?.truncated) {
        hint(translate('ideTestNav.truncated', 'Showing the closest matching files.'))
      }
      const cursor = view.coordsAtPos(selection.main.head)
      const rect = cursor ?? view.dom.getBoundingClientRect()
      useCodeIntelligenceStore.setState({
        chooser: {
          viewId,
          title:
            result?.direction === 'source'
              ? translate('ideTestNav.sourceTitle', 'Go to source')
              : translate('ideTestNav.testTitle', 'Go to test'),
          symbol: name.stem,
          source: 'index',
          items,
          anchor: { x: rect.left, y: cursor ? cursor.bottom + 6 : rect.top + 24 },
          openLocation: open
        }
      })
    }
    async function find() {
      if (!current()) {
        return
      }
      const route = await document.routeFor(doc)
      if (!current()) {
        return
      }
      if (!route || route === 'legacy' || !route.testNavigationProtocol) {
        present(null)
        return
      }
      if (
        JSON.stringify(route.target) !== JSON.stringify(target) ||
        route.pairingRevision !== registration?.revision
      ) {
        return
      }
      let className: string | undefined
      if (name.family === 'classFile') {
        const cached = view.state.field(editorOutline, false)?.roots
        const items = cached ? null : await document.outline(doc).catch(() => null)
        const symbols = cached ?? (items && items !== 'legacy' ? outlineSymbols(doc, items) : [])
        className = caretTrail(symbols, selection.main.head).findLast((symbol) =>
          classKinds.has(symbol.kind)
        )?.name
        if (
          className &&
          (className.length > 160 || !/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(className))
        ) {
          className = undefined
        }
      }
      let result: OpenIdeaTestCounterparts | null = null
      for (let attempt = 0; attempt < 3 && current(); attempt++) {
        result = await callRuntimeRpc<OpenIdeaTestCounterparts>(
          route.target,
          'editor.testCounterparts',
          { worktree: route.worktree, relativePath: route.relativePath, className },
          { wake: false, expectedEnvironmentPairingRevision: route.pairingRevision }
        )
        if (!result.indexing) {
          break
        }
        if (attempt < 2) {
          await new Promise<void>((resolve) => setTimeout(resolve, 350))
        }
      }
      present(result, route)
    }
    void find().catch((error: unknown) => {
      if (inFile.length) {
        present(null)
      } else {
        hint(error instanceof Error ? error.message : String(error), 'warning')
      }
    })
  }
}
