import { relative } from 'node:path'
import type { OpenIdeaStructuralReplaceRequest } from '../../../shared/rpc-contract/editor/openidea-structural'
import { normalizeRuntimePathForComparison } from '../../../shared/file-access/cross-platform-path'
import type { OpenIdeaTextEdit } from '../../../shared/rpc-contract/editor/openidea-document'
import {
  compareStructuralPositions,
  searchOpenIdeaStructure,
  structuralMatchDigest,
  structuralMatchKey,
  type StructuralMatch
} from './openidea-structural-matches'
import { resolveStructuralPath } from './openidea-structural-path'
import { OpenIdeaWorkspaceEdit, type WorkspaceEdit } from './openidea-workspace-edit'
import type { startOpenIdeaServer } from './openidea-server'

const PREVIEW_TEXT_LIMIT = 512_000
const SEARCH_CHANGED = 'The structural matches changed. Run the search again before replacing.'

function completeMatch({ range, text }: StructuralMatch): boolean {
  const { start, end } = range
  if (start.line === end.line) {
    return text.length === end.col - start.col
  }
  const lines = text.split('\n')
  return lines.length === end.line - start.line + 1 && lines.at(-1)?.length === end.col
}

export async function prepareStructuralReplace(
  server: ReturnType<typeof startOpenIdeaServer>,
  root: string,
  request: OpenIdeaStructuralReplaceRequest
) {
  const trust = await server.invoke<{ trusted: boolean }>('project_trust_status', { path: root })
  if (!trust.trusted) {
    return null
  }
  const paths = await Promise.all(
    request.files.map(({ relativePath }) => resolveStructuralPath(root, relativePath))
  )
  const requested = new Map(
    paths.map((path, index) => [
      normalizeRuntimePathForComparison(path),
      { path, matches: request.files[index].matches }
    ])
  )
  if (requested.size !== paths.length) {
    throw new Error('A structural replacement target occurs more than once.')
  }
  const snapshotEdit: WorkspaceEdit = {
    files: paths.map((path) => ({ kind: 'edit', path, edits: [] })),
    preconditions: []
  }
  const snapshot = () =>
    server.invoke<WorkspaceEdit>('prepare_workspace_edit', { edit: snapshotEdit })
  const before = await snapshot()
  const matchesByPath = new Map<string, StructuralMatch[]>()
  let bytes = 0
  let tooLarge = false
  await searchOpenIdeaStructure(
    server,
    { kind: 'files', paths },
    {
      language: request.language,
      pattern: request.pattern,
      replacement: request.replacement,
      maxMatches: 5000
    },
    (file) => {
      const path = normalizeRuntimePathForComparison(file.path)
      const expected = requested.get(path)
      if (!expected || tooLarge) {
        return
      }
      const keys = new Set(expected.matches.map(({ range }) => structuralMatchKey(range)))
      const matches = file.matches.filter(({ range }) => keys.has(structuralMatchKey(range)))
      for (const match of matches) {
        bytes +=
          Buffer.byteLength(match.text, 'utf8') + Buffer.byteLength(match.replacement ?? '', 'utf8')
      }
      tooLarge = bytes > PREVIEW_TEXT_LIMIT
      if (!tooLarge) {
        matchesByPath.set(path, matches)
      }
    }
  )
  if (tooLarge) {
    throw new Error('The structural replacement preview is too large. Choose fewer matches.')
  }
  const files: WorkspaceEdit['files'] = []
  const originals: Record<string, string[]> = Object.create(null)
  for (const [key, { path, matches }] of requested) {
    const found = new Map(
      matchesByPath.get(key)?.map((match) => [structuralMatchKey(match.range), match])
    )
    const edits: OpenIdeaTextEdit[] = []
    const removed: string[] = []
    const expected = [...matches].sort((a, b) =>
      compareStructuralPositions(a.range.start, b.range.start)
    )
    for (const { range, digest } of expected) {
      const match = found.get(structuralMatchKey(range))
      if (!match || structuralMatchDigest(match.text) !== digest || match.replacement === null) {
        throw new Error(SEARCH_CHANGED)
      }
      if (!completeMatch(match)) {
        throw new Error('A selected structural match is too large to preview.')
      }
      if (match.text === match.replacement) {
        continue
      }
      const last = edits.at(-1)
      if (last && compareStructuralPositions(last.range.end, range.start) > 0) {
        throw new Error('Some selected matches overlap. Select only one of each nested match.')
      }
      found.delete(structuralMatchKey(range))
      edits.push({ range, new_text: match.replacement })
      removed.push(match.text)
    }
    if (edits.length) {
      files.push({ kind: 'edit', path, edits })
      originals[relative(root, path)] = removed
    }
  }
  const after = await snapshot()
  if (JSON.stringify(before.preconditions) !== JSON.stringify(after.preconditions)) {
    throw new Error(SEARCH_CHANGED)
  }
  if (!files.length) {
    throw new Error('The replacement does not change the selected matches.')
  }
  const touched = new Set(
    files.flatMap((file) =>
      file.kind === 'edit' ? [normalizeRuntimePathForComparison(file.path)] : []
    )
  )
  const edit = await OpenIdeaWorkspaceEdit.prepare(root, {
    files,
    preconditions: before.preconditions.filter(({ path }) =>
      touched.has(normalizeRuntimePathForComparison(path))
    )
  })
  return {
    edit,
    reply: { kind: 'replacePreview' as const, ticket: edit.ticket, files: edit.files, originals }
  }
}
