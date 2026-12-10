import { randomUUID } from 'node:crypto'
import { lstat, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { delimiter, isAbsolute, join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { BoundedMap } from '../../../shared/collections/bounded-map'
import { sanitizeOpenIdeaLibraryTitle } from '../../../shared/editor/openidea-library-path'
import { isPathInsideOrEqual } from '../../../shared/file-access/cross-platform-path'
import { sortDirEntries } from '../../../shared/file-listing/file-name-sort'
import { openDirectory } from '../../../shared/open-directory'
import {
  isLibraryTreeSegment,
  type OpenIdeaLibraryTreeEntry,
  type OpenIdeaLibraryTreeGroup,
  type OpenIdeaLibraryTreeOperation,
  type OpenIdeaLibraryTreeResult
} from '../../../shared/rpc-contract/editor/openidea-library-tree'
import { windowsFsPath } from '../../wsl/filesystem/wsl-unc-drive-fs-path'
import type { OpenIdeaLibraryRoots, OpenIdeaLibraryRoot } from './openidea-library-roots'
import {
  isProtectedLibraryPath,
  LIBRARY_SOURCE_EXTENSION,
  type OpenIdeaLibrarySourceTarget
} from './openidea-library-source-target'
import type { startOpenIdeaServer } from './openidea-server'

type Server = ReturnType<typeof startOpenIdeaServer>
type BrowseOperation = Extract<OpenIdeaLibraryTreeOperation, { kind: 'open' | 'children' }>
type Catalog = Map<string, OpenIdeaLibraryRoot>
const MAX_ROOTS = 2000
const MAX_DIR_ENTRIES = 20_000
const PAGE_SIZE = 100

async function dependencyCaches() {
  const cargo = process.env.CARGO_HOME || join(homedir(), '.cargo')
  const go = process.env.GOMODCACHE
    ? [process.env.GOMODCACHE]
    : (process.env.GOPATH || join(homedir(), 'go'))
        .split(delimiter)
        .map((path) => join(path, 'pkg', 'mod'))
  const canonical = async (paths: string[]) => {
    const roots = await Promise.all(
      paths.filter((path) => isAbsolute(path)).map((path) => realpath(path).catch(() => null))
    )
    return roots.filter((path) => path !== null)
  }
  return {
    go: await canonical(go),
    cargo: await canonical([join(cargo, 'registry', 'src'), join(cargo, 'git', 'checkouts')])
  }
}

function browsableRoot(
  workspace: string,
  kind: string,
  root: OpenIdeaLibraryRoot,
  caches: Awaited<ReturnType<typeof dependencyCaches>>
) {
  const path = root.path
  if (isProtectedLibraryPath(path) || isPathInsideOrEqual(path, workspace)) {
    return false
  }
  if (root.archive) {
    return /\.(?:jar|zip)$/i.test(path)
  }
  if (kind === 'nodeCore' || kind === 'nodeModules') {
    return /(?:^|[\\/])node_modules[\\/]/i.test(path)
  }
  if (isPathInsideOrEqual(workspace, path)) {
    return true
  }
  if (kind === 'goModules' || kind === 'cargo') {
    const roots = kind === 'cargo' ? caches.cargo : caches.go
    return roots.some((cache) => cache !== path && isPathInsideOrEqual(cache, path))
  }
  return kind !== 'classpath' && kind !== 'maven' && kind !== 'gradle'
}

function isLibraryFile(name: string, archive: boolean) {
  return LIBRARY_SOURCE_EXTENSION.test(name) || (archive && name.endsWith('.class'))
}

async function exactFileType(path: string, directory: boolean): Promise<boolean> {
  const canonical = await realpath(path)
  if (relative(path, canonical) !== '') {
    return false
  }
  const stats = await lstat(path)
  return directory ? stats.isDirectory() : stats.isFile()
}

async function readDiskEntries(path: string) {
  const entries: OpenIdeaLibraryTreeEntry[] = []
  let visited = 0
  const dir = await openDirectory(windowsFsPath(path))
  for await (const entry of dir) {
    if (++visited > MAX_DIR_ENTRIES) {
      break
    }
    if (
      isLibraryTreeSegment(entry.name) &&
      (entry.isDirectory() || (entry.isFile() && isLibraryFile(entry.name, false)))
    ) {
      entries.push({ name: entry.name, isDirectory: entry.isDirectory() })
    }
  }
  return { entries, incomplete: visited > MAX_DIR_ENTRIES }
}

async function readArchiveEntries(server: Server, path: string, segments: string[]) {
  const suffix = segments.length ? `/${segments.join('/')}` : ''
  const list = await server.invoke<{ name: string; kind: string; size: number }[]>('fs_read_dir', {
    path: `${path}!${suffix}`
  })
  const entries = list
    .slice(0, MAX_DIR_ENTRIES)
    .filter(
      (entry) =>
        isLibraryTreeSegment(entry.name) &&
        (entry.kind === 'dir' || (entry.kind === 'file' && isLibraryFile(entry.name, true)))
    )
    .map((entry) => ({ name: entry.name, isDirectory: entry.kind === 'dir' }))
  return { entries, incomplete: list.length > MAX_DIR_ENTRIES }
}

export class OpenIdeaLibraryTree {
  private readonly catalogs = new BoundedMap<string, Catalog>({ maxEntries: 8 })

  constructor(
    private readonly projectRoot: string,
    private readonly inventory: OpenIdeaLibraryRoots
  ) {}

  async groups(
    server: Server,
    workspace: string,
    refresh: boolean
  ): Promise<OpenIdeaLibraryTreeResult> {
    const { groups, complete } = await this.inventory.inventory(server, refresh)
    const caches = await dependencyCaches()
    const existingIds = new Map(
      [...(this.catalogs.get(workspace) ?? [])].map(([id, root]) => [root.path, id])
    )
    const catalog: Catalog = new Map()
    const result: OpenIdeaLibraryTreeGroup[] = []
    for (const group of groups) {
      const roots: OpenIdeaLibraryTreeGroup['roots'] = []
      for (const root of group.roots) {
        if (catalog.size >= MAX_ROOTS) {
          break
        }
        if (!browsableRoot(this.projectRoot, group.kind, root, caches)) {
          continue
        }
        const id = existingIds.get(root.path) ?? randomUUID()
        existingIds.set(root.path, id)
        catalog.set(id, root)
        roots.push({
          id,
          name:
            group.kind === 'goModules'
              ? root.name.split('/').map(sanitizeOpenIdeaLibraryTitle).join('/').slice(0, 160)
              : sanitizeOpenIdeaLibraryTitle(root.name),
          archive: root.archive
        })
      }
      if (roots.length) {
        result.push({
          name: sanitizeOpenIdeaLibraryTitle(group.name),
          roots
        })
      }
    }
    this.catalogs.set(workspace, catalog)
    return { kind: 'groups', groups: result, incomplete: !complete || catalog.size >= MAX_ROOTS }
  }

  async children(
    server: Server,
    workspace: string,
    operation: Extract<BrowseOperation, { kind: 'children' }>
  ): Promise<OpenIdeaLibraryTreeResult> {
    const node = this.node(workspace, operation)
    if (!node || !(await exactFileType(node.path, !node.root.archive))) {
      return { kind: 'unavailable' }
    }
    const { entries, incomplete } = node.root.archive
      ? await readArchiveEntries(server, node.path, operation.segments)
      : await readDiskEntries(node.path)
    if (!(await exactFileType(node.path, !node.root.archive))) {
      return { kind: 'unavailable' }
    }
    sortDirEntries(entries)
    const end = operation.offset + PAGE_SIZE
    return {
      kind: 'entries',
      entries: entries.slice(operation.offset, end),
      nextOffset: end < entries.length ? end : null,
      incomplete
    }
  }

  async source(
    workspace: string,
    operation: Extract<BrowseOperation, { kind: 'open' }>
  ): Promise<OpenIdeaLibrarySourceTarget | null> {
    const node = this.node(workspace, operation)
    const name = operation.segments.at(-1)
    if (
      !node ||
      !name ||
      !isLibraryFile(name, node.root.archive) ||
      !(await exactFileType(node.path, false))
    ) {
      return null
    }
    if (!node.root.archive) {
      return { path: node.path, title: sanitizeOpenIdeaLibraryTitle(name) }
    }
    const archive = pathToFileURL(node.path).href.replaceAll('!', '%21')
    const entry = operation.segments.map(encodeURIComponent).join('/')
    return {
      uri: `jar:${archive}!/${entry}`,
      archivePath: node.path,
      title: sanitizeOpenIdeaLibraryTitle(name.replace(/\.class$/, '.java'))
    }
  }

  private node(workspace: string, operation: BrowseOperation) {
    const root = this.catalogs.get(workspace)?.get(operation.root)
    if (!root || !operation.segments.every(isLibraryTreeSegment)) {
      return null
    }
    const path = root.archive ? root.path : join(root.path, ...operation.segments)
    if (path.length > 4096 || !isPathInsideOrEqual(root.path, path)) {
      return null
    }
    return { root, path }
  }
}
