import {
  diagnosticCount,
  forEachDiagnostic,
  setDiagnosticsEffect,
  type Diagnostic
} from '@codemirror/lint'
import { Prec, type Extension } from '@codemirror/state'
import { keymap, ViewPlugin, type EditorView } from '@codemirror/view'
import { create } from 'zustand'
import { translate as t } from '@/i18n/i18n'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import { revealCodePosition } from './reveal-code-position'

type Severity = Diagnostic['severity']
type Problem = {
  from: number
  to: number
  line: number
  column: number
  diagnostic: Diagnostic
}
export type EditorFileProblemReport = {
  problems: Problem[]
  counts: Record<Severity, number>
  jump: (index: number) => boolean
  move: (direction: 1 | -1) => void
}
const priority: Record<Severity, number> = { error: 0, warning: 1, info: 2, hint: 3 }

export const useEditorFileProblems = create<{
  reports: Record<string, EditorFileProblemReport | undefined>
}>(() => ({ reports: {} }))

function collectProblems(view: EditorView): Problem[] {
  const problems: Problem[] = []
  forEachDiagnostic(view.state, (diagnostic, from, to) => {
    const line = view.state.doc.lineAt(from)
    problems.push({ diagnostic, from, to, line: line.number, column: from - line.from + 1 })
  })
  return problems.sort(
    (left, right) =>
      left.from - right.from ||
      priority[left.diagnostic.severity] - priority[right.diagnostic.severity]
  )
}

function revealProblem(view: EditorView, viewId: string, from: number, diagnostic: Diagnostic) {
  revealCodePosition(view, from)
  useCodeIntelligenceStore.getState().showStatusHint({
    viewId,
    text: diagnostic.message,
    tone: priority[diagnostic.severity] <= priority.warning ? 'warning' : 'info'
  })
}

function moveToProblem(view: EditorView, viewId: string, direction: 1 | -1): void {
  const all = collectProblems(view)
  const actionable = all.filter(
    ({ diagnostic }) => priority[diagnostic.severity] <= priority.warning
  )
  const problems = (actionable.length ? actionable : all).filter(
    (item, index, list) => index === 0 || item.from !== list[index - 1].from
  )
  const head = view.state.selection.main.head
  const target =
    direction === 1
      ? (problems.find((item) => item.from > head) ?? problems[0])
      : (problems.findLast((item) => item.from < head && item.to <= head) ?? problems.at(-1))
  if (target) {
    revealProblem(view, viewId, target.from, target.diagnostic)
  } else {
    useCodeIntelligenceStore.getState().showStatusHint({
      viewId,
      text: t('ideProblems.noNavigation', 'No diagnostics to navigate in this file.'),
      tone: 'info'
    })
  }
}

function sameProblems(previous: Problem[], current: Problem[]) {
  return (
    previous.length === current.length &&
    previous.every((item, index) => {
      const other = current[index]
      return (
        item.diagnostic === other.diagnostic &&
        item.from === other.from &&
        item.to === other.to &&
        item.line === other.line &&
        item.column === other.column
      )
    })
  )
}

export function createEditorFileProblemsExtension(viewId: string): Extension {
  const publisher = ViewPlugin.define((view) => {
    let published: Problem[] = []
    const remove = () => {
      useEditorFileProblems.setState(({ reports }) => {
        const remaining = { ...reports }
        delete remaining[viewId]
        return { reports: remaining }
      })
    }

    function publish() {
      const problems = collectProblems(view)
      if (sameProblems(published, problems)) {
        return
      }
      published = problems
      if (!problems.length) {
        remove()
        return
      }
      const counts: EditorFileProblemReport['counts'] = { error: 0, warning: 0, info: 0, hint: 0 }
      for (const { diagnostic } of problems) {
        counts[diagnostic.severity]++
      }
      const report: EditorFileProblemReport = {
        problems,
        counts,
        jump(index) {
          const expected = problems[index]?.diagnostic
          const target =
            expected && collectProblems(view).find(({ diagnostic }) => diagnostic === expected)
          if (!target) {
            return false
          }
          revealProblem(view, viewId, target.from, target.diagnostic)
          return true
        },
        move: (direction) => moveToProblem(view, viewId, direction)
      }
      useEditorFileProblems.setState(({ reports }) => ({
        reports: { ...reports, [viewId]: report }
      }))
    }

    publish()
    return {
      update(update) {
        if (
          (update.docChanged && (published.length || diagnosticCount(update.state))) ||
          update.transactions.some(({ effects }) =>
            effects.some((effect) => effect.is(setDiagnosticsEffect))
          )
        ) {
          publish()
        }
      },
      destroy() {
        if (published.length) {
          remove()
        }
      }
    }
  })

  return [
    publisher,
    Prec.high(
      keymap.of([
        {
          key: 'F8',
          run(view) {
            moveToProblem(view, viewId, 1)
            return true
          }
        },
        {
          key: 'Shift-F8',
          run(view) {
            moveToProblem(view, viewId, -1)
            return true
          }
        }
      ])
    )
  ]
}
