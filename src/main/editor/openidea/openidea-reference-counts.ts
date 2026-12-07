import { relativePathInsideRoot } from '../../../shared/file-access/cross-platform-path'
import type { OpenIdeaLocation } from '../../../shared/rpc-contract/editor/openidea-document'
import type { OpenIdeaPosition } from '../../../shared/rpc-contract/editor/openidea-params'
import type { startOpenIdeaServer } from './openidea-server'

type Server = ReturnType<typeof startOpenIdeaServer>
type IndexedReferences = { locations: OpenIdeaLocation[]; incomplete?: unknown }

async function indexedReferences(
  server: Server,
  doc: number,
  pos: OpenIdeaPosition,
  request: number,
  channel: number
) {
  // A transport timeout closes the shared IDE process. Cancel only this background request.
  const cancel = setTimeout(() => {
    void server.invoke('cancel_request', { id: request }, null).catch(() => {})
  }, 3_000)
  try {
    return await server.invoke<IndexedReferences>(
      'lsp_references',
      {
        request,
        doc,
        pos,
        includeDeclaration: false,
        projectWide: false,
        libraries: false,
        onPartial: { $channel: channel }
      },
      null
    )
  } catch {
    return null
  } finally {
    clearTimeout(cancel)
  }
}

const readingReferences = new WeakSet<Server>()

export async function countIndexedOpenIdeaReferences(
  server: Server,
  doc: number,
  root: string,
  positions: readonly OpenIdeaPosition[],
  firstRequest: number
): Promise<(number | null)[]> {
  if (readingReferences.has(server)) {
    return positions.map(() => null)
  }
  readingReferences.add(server)
  const counts: (number | null)[] = []
  const partial = server.outputChannel(() => {})
  try {
    for (const [index, pos] of positions.entries()) {
      const request = firstRequest + index
      const reply = await indexedReferences(server, doc, pos, request, partial.id)
      if (!reply) {
        return [...counts, ...positions.slice(index).map(() => null)]
      }
      if (reply.incomplete != null) {
        counts.push(null)
        continue
      }
      const locations = new Set<string>()
      for (const { path, range, uri } of reply.locations) {
        const relative = !uri && relativePathInsideRoot(root, path)
        if (relative) {
          locations.add(JSON.stringify([relative, range.start, range.end]))
        }
      }
      counts.push(locations.size)
    }
    return counts
  } finally {
    readingReferences.delete(server)
    partial.dispose()
  }
}
