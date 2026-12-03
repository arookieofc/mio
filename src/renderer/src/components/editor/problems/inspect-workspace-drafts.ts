import { toLf } from '../../../../../shared/editor/saving/editor-end-of-line'
import type { ProblemsResult } from '../../../../../shared/rpc-contract/editor/openidea-problems'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import type { editorWorkspaceClient } from '@/lib/editor/file-operations/editor-workspace-client'
import { captureDrafts, assertDraftsCurrent } from '../codemirror/openidea-workspace-drafts'
import { sendOpenIdeaDocument } from '../codemirror/openidea-document-rpc'

export async function inspectWorkspaceDrafts(
  client: NonNullable<ReturnType<typeof editorWorkspaceClient>>,
  previous: string | null
) {
  const workspace = client.workspace
  const route = {
    target: workspace.target,
    worktree: toRuntimeWorktreeSelector(workspace.worktreeId),
    pairingRevision: client.pairingRevision
  }
  const drafts = captureDrafts(workspace)
  const pins: { relativePath: string; handle: string; version: number }[] = []
  try {
    for (const { relativePath, text } of drafts.values()) {
      client.assertCurrent()
      const opened = await sendOpenIdeaDocument(
        { ...route, relativePath },
        { kind: 'open', text: toLf(text) }
      )
      if (opened.kind !== 'opened') {
        throw new Error('A workspace draft changed. Inspect again after it synchronizes.')
      }
      pins.push({ relativePath, handle: opened.handle, version: opened.version })
    }
    client.assertCurrent()
    assertDraftsCurrent(workspace, drafts)
    return await client.request<ProblemsResult>('editor.projectProblems', {
      operation: {
        kind: 'start',
        previous,
        drafts: pins.map(({ handle, version }) => ({ handle, version }))
      }
    })
  } finally {
    await Promise.allSettled(
      pins.map(({ relativePath, handle }) =>
        sendOpenIdeaDocument({ ...route, relativePath }, { kind: 'close', handle })
      )
    )
  }
}
