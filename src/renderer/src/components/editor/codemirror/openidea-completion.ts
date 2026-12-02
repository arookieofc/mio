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
import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import { useAppStore } from '@/store'
import {
  resolveSourceCopy,
  type WorkspaceResource
} from '@/lib/workspace/ownership/workspace-copy-owner'
import { buildWorkspaceFileContextForFile } from '@/runtime/files/workspace-file-host-routing'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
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

export function createOpenIdeaCompletionSource() {
  let capability: { owner: string; expires: number; ready: Promise<boolean> } | undefined
  return async (
    ctx: {
      filePath: string
      workspaceRoot: string | null
      worktreeId?: string
      source?: WorkspaceResource
    },
    context: CompletionContext,
    from: number
  ): Promise<CompletionResult | 'legacy' | null> => {
    if (!ctx.worktreeId || !ctx.workspaceRoot) {
      return 'legacy'
    }
    if (ctx.source?.externalSshTargetId) {
      return null
    }
    let environmentId = ctx.source?.runtimeEnvironmentId
    if (ctx.source?.operationProvenance) {
      const copy = resolveSourceCopy(useAppStore.getState(), ctx.worktreeId, ctx.source)
      if (copy.kind !== 'resolved' || copy.owner.at !== 'local') {
        return null
      }
      environmentId =
        copy.owner.endpoint.kind === 'environment' ? copy.owner.endpoint.environmentId : null
    }
    const { target, connectionId } = buildWorkspaceFileContextForFile(
      ctx.worktreeId,
      ctx.workspaceRoot,
      ctx.filePath,
      environmentId
    )
    if (connectionId) {
      return null
    }
    const fallback = target.kind === 'local' ? 'legacy' : null
    const relativePath = relativePathInsideRoot(ctx.workspaceRoot, ctx.filePath)
    if (!relativePath || context.state.doc.length > 1_000_000) {
      return fallback
    }
    const owner = JSON.stringify(target)
    if (!capability || capability.owner !== owner || capability.expires < Date.now()) {
      capability = {
        owner,
        expires: Date.now() + 60_000,
        ready: callRuntimeRpc<{ configured: boolean }>(
          target,
          'editor.openIdeaStatus',
          {},
          { wake: false }
        ).then(
          (s) => s.configured,
          () => false
        )
      }
    }
    if (!(await capability.ready) || context.aborted) {
      return fallback
    }
    const line = context.state.doc.lineAt(context.pos)
    const items = await callRuntimeRpc<OpenIdeaCompletion[]>(
      target,
      'editor.complete',
      {
        worktree: toRuntimeWorktreeSelector(ctx.worktreeId),
        relativePath,
        text: context.state.doc.toString(),
        pos: { line: line.number - 1, col: context.pos - line.from }
      },
      { wake: false }
    ).catch(() => null)
    if (!items) {
      return fallback
    }
    return !context.aborted && items.length
      ? { from, options: items.map((item) => toOption(item, context.state.doc, ctx.filePath)) }
      : null
  }
}
