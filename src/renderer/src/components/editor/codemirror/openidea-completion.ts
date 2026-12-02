import {
  pickedCompletion,
  snippet,
  type Completion,
  type CompletionContext,
  type CompletionResult
} from '@codemirror/autocomplete'
import type { Text } from '@codemirror/state'
import type {
  OpenIdeaCompletion,
  OpenIdeaPosition
} from '../../../../../shared/rpc-contract/editor/openidea-params'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { createEditorRouteResolver, type OpenIdeaEditorContext } from './openidea-editor-route'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import { lspSnippetToCm, lspSnippetToPlainWithCaret, snippetVariables } from './openidea-snippet'

function offset(doc: Text, pos: OpenIdeaPosition): number {
  const line = doc.line(pos.line + 1)
  return Math.min(line.to, line.from + pos.col)
}

function toOption(item: OpenIdeaCompletion, doc: Text, file: string): Completion {
  return {
    label: item.label,
    detail: item.detail ?? undefined,
    type: item.kind ?? 'text',
    info: item.documentation?.value,
    apply(view, completion, from, to) {
      if (view.state.doc !== doc) {
        return
      }
      const start = item.replaceRange ? offset(doc, item.replaceRange.start) : from
      const end = item.replaceRange ? offset(doc, item.replaceRange.end) : to
      const vars = snippetVariables(file.replaceAll('\\', '/'))
      if (item.isSnippet && !item.additionalEdits.length) {
        snippet(lspSnippetToCm(item.insertText, vars))(view, completion, start, end)
        return
      }
      const inserted = item.isSnippet
        ? lspSnippetToPlainWithCaret(item.insertText, vars)
        : { text: item.insertText, caret: item.insertText.length }
      const changes = view.state.changes([
        ...item.additionalEdits.map((edit) => ({
          from: offset(doc, edit.range.start),
          to: offset(doc, edit.range.end),
          insert: edit.new_text
        })),
        { from: start, to: end, insert: inserted.text }
      ])
      view.dispatch({
        changes,
        selection: { anchor: changes.mapPos(end, 1) - inserted.text.length + inserted.caret },
        annotations: pickedCompletion.of(completion),
        userEvent: 'input.complete'
      })
    }
  }
}

export function createOpenIdeaCompletionSource(document?: OpenIdeaEditorDocument) {
  const resolve = document?.resolve ?? createEditorRouteResolver()
  return async (
    ctx: OpenIdeaEditorContext,
    context: CompletionContext,
    from: number
  ): Promise<CompletionResult | 'legacy' | null> => {
    const route = await resolve(ctx, context.state.doc.length)
    if (!route || route === 'legacy' || context.aborted) {
      return route === 'legacy' ? route : null
    }
    const { target, worktree, relativePath } = route
    const fallback = target.kind === 'local' ? 'legacy' : null
    const line = context.state.doc.lineAt(context.pos)
    const pos = { line: line.number - 1, col: context.pos - line.from }
    const trigger = context.matchBefore(/[.:/]$/u)?.text ?? null
    const liveDocument = route.documentProtocol === 1 ? document : undefined
    const doc = context.state.doc
    let live = await liveDocument?.complete(doc, pos, trigger)
    if (
      liveDocument &&
      !liveDocument.hasLoadedSemantics &&
      live?.length === 0 &&
      !context.aborted &&
      trigger === '.' &&
      pos.col >= 2 &&
      /\.[cm]?[jt]sx?$/i.test(ctx.filePath)
    ) {
      // During TypeScript startup the receiver's hover reports whether imports are still loading.
      const receiver = { line: pos.line, col: pos.col - 2 }
      if (
        (await liveDocument.waitForSemantics(doc, receiver).catch(() => false)) &&
        !context.aborted
      ) {
        live = await liveDocument.complete(doc, pos, trigger)
      }
    }
    const items =
      live ??
      (await callRuntimeRpc<OpenIdeaCompletion[]>(
        target,
        'editor.complete',
        {
          worktree,
          relativePath,
          text: context.state.doc.toString(),
          pos
        },
        { wake: false }
      ).catch(() => null))
    if (!items) {
      return fallback
    }
    return !context.aborted && items.length
      ? { from, options: items.map((item) => toOption(item, context.state.doc, ctx.filePath)) }
      : null
  }
}
