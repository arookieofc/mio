import { randomUUID } from 'node:crypto'
import { lstat, realpath } from 'node:fs/promises'
import { basename, isAbsolute, relative } from 'node:path'
import { BoundedMap } from '../../../shared/collections/bounded-map'
import { sanitizeOpenIdeaLibraryTitle } from '../../../shared/editor/openidea-library-path'
import { relativePathInsideRoot } from '../../../shared/file-access/cross-platform-path'
import type { OpenIdeaLocation } from '../../../shared/rpc-contract/editor/openidea-document'
import type {
  OpenIdeaLibrarySource,
  OpenIdeaLibrarySourceResult
} from '../../../shared/rpc-contract/editor/openidea-library-source'
import type {
  OpenIdeaLibraryTreeOperation,
  OpenIdeaLibraryTreeResult
} from '../../../shared/rpc-contract/editor/openidea-library-tree'
import { REMOTE_RPC_MAX_CONTENT_BYTES } from '../../../shared/remote-runtime/rpc/remote-rpc-content-budget'
import {
  openLocalRegularFile,
  readLocalFileBounded
} from '../../filesystem/local-file-io/local-regular-file-read'
import { OpenIdeaLibraryRoots } from './openidea-library-roots'
import { OpenIdeaLibraryTree } from './openidea-library-tree'
import {
  isProtectedLibraryPath,
  LIBRARY_SOURCE_EXTENSION,
  parseLibraryArchiveSource,
  type OpenIdeaLibrarySourceTarget
} from './openidea-library-source-target'
import type { startOpenIdeaServer } from './openidea-server'

type Server = ReturnType<typeof startOpenIdeaServer>
type Grant = { workspace: string; source: OpenIdeaLibrarySourceTarget; expires: number }
const LIBRARY_LINK_DIR = /(?:^|\/)(?:node_modules|site-packages|\.venv|vendor)\//
const SOURCE_LIMIT = REMOTE_RPC_MAX_CONTENT_BYTES
const GRANT_LIFETIME_MS = 15 * 60_000

export class OpenIdeaLibrarySources {
  private readonly roots = new OpenIdeaLibraryRoots()
  private readonly grants = new BoundedMap<string, Grant>({ maxEntries: 256 })
  private readonly handles = new BoundedMap<string, string>({ maxEntries: 256 })

  private readonly tree: OpenIdeaLibraryTree

  constructor(private readonly root: string) {
    this.tree = new OpenIdeaLibraryTree(root, this.roots)
  }

  async browse(
    server: Server,
    workspace: string,
    operation: OpenIdeaLibraryTreeOperation
  ): Promise<OpenIdeaLibraryTreeResult> {
    if (!(await this.isTrusted(server))) {
      return { kind: 'unavailable' }
    }
    try {
      switch (operation.kind) {
        case 'groups':
          return await this.tree.groups(server, workspace, operation.refresh === true)
        case 'children':
          return await this.tree.children(server, workspace, operation)
        case 'open': {
          const source = await this.tree.source(workspace, operation)
          return source
            ? { kind: 'source', source: this.grant(workspace, source) }
            : { kind: 'unavailable' }
        }
      }
    } catch {
      return { kind: 'unavailable' }
    }
  }

  private grant(workspace: string, source: OpenIdeaLibrarySourceTarget): OpenIdeaLibrarySource {
    const key = JSON.stringify([workspace, source.path, source.uri])
    const handle = this.handles.get(key) ?? randomUUID()
    this.handles.set(key, handle)
    this.grants.set(handle, { workspace, source, expires: Date.now() + GRANT_LIFETIME_MS })
    return { handle, title: source.title }
  }

  async identifyLocations(server: Server, workspace: string, items: OpenIdeaLocation[]) {
    const candidates = items.filter((item) => {
      const localPath = !item.uri && relativePathInsideRoot(this.root, item.path)
      return !localPath || LIBRARY_LINK_DIR.test(localPath)
    })
    if (!candidates.length || !(await this.isTrusted(server))) {
      return items
    }
    const allowed = new Set(candidates.slice(0, 64))
    return Promise.all(
      items.map((item) =>
        allowed.has(item) ? this.identify(server, workspace, item) : Promise.resolve(item)
      )
    )
  }

  private async isTrusted(server: Server): Promise<boolean> {
    const status = await server
      .invoke<{ trusted: boolean }>('project_trust_status', { path: this.root })
      .catch(() => null)
    return status?.trusted === true
  }

  private async identify(
    server: Server,
    workspace: string,
    item: OpenIdeaLocation
  ): Promise<OpenIdeaLocation> {
    const localPath = !item.uri && relativePathInsideRoot(this.root, item.path)
    if (localPath && !LIBRARY_LINK_DIR.test(localPath)) {
      return item
    }
    try {
      const source = await this.findSource(server, item)
      if (!source) {
        return item
      }
      return { ...item, library: this.grant(workspace, source) }
    } catch {
      return item
    }
  }

  private async findSource(
    server: Server,
    item: OpenIdeaLocation
  ): Promise<OpenIdeaLibrarySourceTarget | null> {
    if (item.uri) {
      if (item.uri.length > 8192) {
        return null
      }
      if (item.uri.startsWith('jdt://contents/') || item.uri.startsWith('csharp:')) {
        const path = new URL(item.uri).pathname
        const fallback = item.uri.startsWith('jdt:') ? 'Library.java' : 'Library.cs'
        const title =
          sanitizeOpenIdeaLibraryTitle(
            basename(decodeURIComponent(path)).replace(/\.class$/, '.java')
          ) || fallback
        return { title, uri: item.uri }
      }
      const archive = parseLibraryArchiveSource(item.uri)
      const canonical = archive && (await realpath(archive.path))
      if (archive && canonical && (await this.roots.permits(server, canonical, true))) {
        return {
          title: sanitizeOpenIdeaLibraryTitle(basename(archive.entry).replace(/\.class$/, '.java')),
          uri: item.uri,
          archivePath: canonical
        }
      }
      return null
    }
    if (
      !isAbsolute(item.path) ||
      !LIBRARY_SOURCE_EXTENSION.test(item.path) ||
      isProtectedLibraryPath(item.path)
    ) {
      return null
    }
    const path = await realpath(item.path)
    if (
      relativePathInsideRoot(this.root, path) ||
      isProtectedLibraryPath(path) ||
      !LIBRARY_SOURCE_EXTENSION.test(path)
    ) {
      return null
    }
    return (await this.roots.permits(server, path, false))
      ? { path, title: sanitizeOpenIdeaLibraryTitle(basename(path)) }
      : null
  }

  async read(
    server: Server,
    workspace: string,
    handle: string
  ): Promise<OpenIdeaLibrarySourceResult> {
    const grant = this.grants.get(handle)
    if (!grant || grant.workspace !== workspace || grant.expires <= Date.now()) {
      return { kind: 'unavailable' }
    }
    if (!(await this.isTrusted(server))) {
      return { kind: 'unavailable' }
    }
    try {
      const { path, uri, archivePath } = grant.source
      if (uri) {
        if (archivePath) {
          const archive = parseLibraryArchiveSource(uri)
          if (!archive || relative(archivePath, await realpath(archive.path)) !== '') {
            return { kind: 'unavailable' }
          }
        }
        const result = await server.invoke<{ text: string }>('lsp_virtual_document', { uri })
        return Buffer.byteLength(result.text) <= SOURCE_LIMIT && !result.text.includes('\0')
          ? { kind: 'source', text: result.text }
          : { kind: 'unavailable' }
      }
      if (!path || relative(path, await realpath(path)) !== '') {
        return { kind: 'unavailable' }
      }
      const opened = await openLocalRegularFile(path)
      try {
        const after = await lstat(path)
        if (
          !after.isFile() ||
          after.dev !== opened.stats.dev ||
          after.ino !== opened.stats.ino ||
          relative(path, await realpath(path)) !== ''
        ) {
          return { kind: 'unavailable' }
        }
        const bytes = await readLocalFileBounded(opened.handle, SOURCE_LIMIT, opened.stats.size)
        const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
        return text.includes('\0') ? { kind: 'unavailable' } : { kind: 'source', text }
      } finally {
        await opened.handle.close()
      }
    } catch {
      return { kind: 'unavailable' }
    }
  }
}
