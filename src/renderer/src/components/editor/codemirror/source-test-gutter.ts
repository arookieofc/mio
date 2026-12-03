import { syntaxTree } from '@codemirror/language'
import { RangeSet, type Extension } from '@codemirror/state'
import {
  type EditorView,
  gutter,
  GutterMarker,
  keymap,
  ViewPlugin,
  type ViewUpdate
} from '@codemirror/view'
import { translate } from '@/i18n/i18n'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import {
  findSourceTestTargets,
  SOURCE_TEST_MAX_LENGTH,
  sourceTestLanguage
} from '../../../../../shared/editor/source-test-targets'
import type { OpenIdeaSourceTest } from '../../../../../shared/rpc-contract/editor/openidea-run'
import { openSourceTestRun } from '../workspace-editor-actions'

class SourceTestMarker extends GutterMarker {
  constructor(
    readonly test: OpenIdeaSourceTest,
    readonly run: (test: OpenIdeaSourceTest) => void
  ) {
    super()
  }

  eq(other: SourceTestMarker): boolean {
    return other.test.line === this.test.line && other.test.name === this.test.name
  }

  toDOM(): HTMLElement {
    const button = document.createElement('button')
    button.type = 'button'
    button.tabIndex = -1
    const label = translate('projectRun.sourceTest.runNamed', 'Run test {{name}}', {
      name: this.test.name
    })
    button.setAttribute('aria-label', label)
    button.title = label
    button.className =
      'inline-flex size-4 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring'
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    svg.classList.add('size-3')
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon')
    icon.setAttribute('points', '7 4 20 12 7 20')
    icon.setAttribute('fill', 'currentColor')
    svg.append(icon)
    button.append(svg)
    button.addEventListener('click', () => this.run(this.test))
    return button
  }
}

export function sourceTestGutter(filePath: string, workspace: EditorSourceWorkspace): Extension {
  const relativePath = relativePathInsideRoot(workspace.root, filePath)
  const language = relativePath && sourceTestLanguage(relativePath)
  if (!relativePath || !language) {
    return []
  }

  const hostId =
    workspace.target.kind === 'environment'
      ? toRuntimeExecutionHostId(workspace.target.environmentId)
      : 'local'
  const targets = (view: EditorView) => {
    const { doc, readOnly } = view.state
    return readOnly || doc.length > SOURCE_TEST_MAX_LENGTH
      ? []
      : findSourceTestTargets(language, doc.toString(), syntaxTree(view.state).topNode)
  }
  const run = (test: OpenIdeaSourceTest) => openSourceTestRun(workspace.worktreeId, hostId, test)
  const markers = (view: EditorView): RangeSet<SourceTestMarker> =>
    RangeSet.of(
      targets(view).map(({ from, name }) => {
        const line = view.state.doc.lineAt(from)
        return new SourceTestMarker({ relativePath, line: line.number, name }, run).range(line.from)
      })
    )
  const plugin = ViewPlugin.fromClass(
    class {
      markers: RangeSet<SourceTestMarker>

      constructor(view: EditorView) {
        this.markers = markers(view)
      }

      update(update: ViewUpdate): void {
        if (
          update.docChanged ||
          syntaxTree(update.startState) !== syntaxTree(update.state) ||
          update.startState.readOnly !== update.state.readOnly
        ) {
          this.markers = markers(update.view)
        }
      }
    }
  )
  return [
    plugin,
    keymap.of([
      {
        key: 'Ctrl-Shift-F10',
        mac: 'Ctrl-Shift-r',
        run: (view) => {
          const { head } = view.state.selection.main
          const target = targets(view).find(({ from, to }) => from <= head && head <= to)
          if (!target) {
            return false
          }
          run({ relativePath, line: view.state.doc.lineAt(target.from).number, name: target.name })
          return true
        }
      }
    ]),
    gutter({ markers: (view) => view.plugin(plugin)?.markers ?? RangeSet.empty })
  ]
}
