import { stat } from 'node:fs/promises'
import { relative, resolve, sep } from 'node:path'
import type { OpenIdeaReplaceRequest } from '../../../shared/rpc-contract/editor/openidea-replace'
import type { OpenIdeaTextEdit } from '../../../shared/rpc-contract/editor/openidea-document'
import { normalizeRuntimePathForComparison } from '../../../shared/file-access/cross-platform-path'
import { normalizeRuntimeRelativePath } from '../../runtime/files/paths/runtime-relative-paths'
import { canonicalProjectPath } from './openidea-project-path'
import type { startOpenIdeaServer } from './openidea-server'
import { OpenIdeaWorkspaceEdit, type WorkspaceEdit } from './openidea-workspace-edit'

const TEXT_LIMIT = 1_000_000
const REPLY_TEXT_LIMIT = 512_000

async function resolveReplacePath(root: string, relativePath: string): Promise<string> {
  const path = resolve(root, normalizeRuntimeRelativePath(relativePath, root))
  const actual = await canonicalProjectPath(root, path)
  if (
    relative(path, actual) ||
    relative(root, actual)
      .split(sep)
      .some((part) => part.toLowerCase() === '.git')
  ) {
    throw new Error('This search result refers to a linked or protected file.')
  }
  const info = await stat(actual)
  if (!info.isFile() || info.size > TEXT_LIMIT) {
    throw new Error('A replacement target is not an editable text file within the size limit.')
  }
  return actual
}

export async function prepareWorkspaceReplace(
  server: ReturnType<typeof startOpenIdeaServer>,
  root: string,
  request: OpenIdeaReplaceRequest
) {
  const trust = await server.invoke<{ trusted: boolean }>('project_trust_status', { path: root })
  if (!trust.trusted) {
    return null
  }
  const paths = await Promise.all(
    request.files.map((file) => resolveReplacePath(root, file.relativePath))
  )
  if (new Set(paths).size !== paths.length) {
    throw new Error('A replacement target occurs more than once.')
  }

  const snapshotEdit: WorkspaceEdit = {
    files: paths.map((path) => ({ kind: 'edit', path, edits: [] })),
    preconditions: []
  }
  const snapshot = () =>
    server.invoke<WorkspaceEdit>('prepare_workspace_edit', { edit: snapshotEdit })
  const initial = await snapshot()
  const query = {
    pattern: request.pattern,
    isRegex: request.useRegex,
    caseSensitive: request.caseSensitive,
    wholeWord: request.wholeWord,
    include: [],
    exclude: [],
    scope: { kind: 'project' },
    maxMatches: 0
  }
  const files: WorkspaceEdit['files'] = []
  const originals: Record<string, string[]> = Object.create(null)
  let replyLength = 0
  for (const [index, path] of paths.entries()) {
    const matches = request.files[index].matches
    const expected = new Map(matches.map(({ line, col, length }) => [`${line}:${col}`, length]))
    const preview = await server.invoke<{ before: string; edits: OpenIdeaTextEdit[] }>(
      'replace_preview',
      {
        query,
        replacement: request.replacement,
        preserveCase: false,
        path,
        only: matches.map(({ line, col }) => ({ line, col }))
      }
    )
    if (preview.before.length > TEXT_LIMIT) {
      throw new Error('A replacement target exceeds the IDE text limit.')
    }
    const lines = preview.before.split('\n')
    const edits: OpenIdeaTextEdit[] = []
    const removed: string[] = []
    for (const edit of preview.edits) {
      const { start, end } = edit.range
      const key = `${start.line}:${start.col}`
      const length = expected.get(key)
      if (length === undefined || start.line !== end.line || end.col - start.col !== length) {
        throw new Error('The matches changed. Run the search again before previewing replacements.')
      }
      expected.delete(key)
      const original = lines[start.line].slice(start.col, end.col)
      if (original !== edit.new_text) {
        edits.push(edit)
        removed.push(original)
        replyLength += original.length + edit.new_text.length
      }
    }
    if (expected.size || preview.edits.length !== matches.length) {
      throw new Error('The matches changed. Run the search again before previewing replacements.')
    }
    if (replyLength > REPLY_TEXT_LIMIT) {
      throw new Error('The replacement preview is too large. Select fewer matches.')
    }
    if (edits.length) {
      files.push({ kind: 'edit', path, edits })
      originals[relative(root, path)] = removed
    }
  }
  if (!files.length) {
    throw new Error('These replacements would leave the files unchanged.')
  }

  const final = await snapshot()
  const captured = new Map(initial.preconditions.map(({ path, hash }) => [path, hash]))
  if (
    captured.size !== final.preconditions.length ||
    final.preconditions.some(({ path, hash }) => captured.get(path) !== hash)
  ) {
    throw new Error('A replacement target changed while preparing the preview.')
  }
  const affected = new Set(
    files.flatMap((file) =>
      file.kind === 'edit' ? [normalizeRuntimePathForComparison(file.path)] : []
    )
  )
  const edit = await OpenIdeaWorkspaceEdit.prepare(root, {
    files,
    preconditions: initial.preconditions.filter(({ path }) =>
      affected.has(normalizeRuntimePathForComparison(path))
    )
  })
  return {
    edit,
    reply: { kind: 'replacePreview' as const, ticket: edit.ticket, files: edit.files, originals }
  }
}
