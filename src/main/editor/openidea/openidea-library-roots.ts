import { realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative } from 'node:path'
import { isPathInsideOrEqual } from '../../../shared/file-access/cross-platform-path'
import type { startOpenIdeaServer } from './openidea-server'

type Server = ReturnType<typeof startOpenIdeaServer>
type ReportedGroup = { kind: string; name: string; roots: { path: string; name: string }[] }
export type OpenIdeaLibraryRoot = { path: string; archive: boolean; name: string }
type LibraryGroup = { kind: string; name: string; roots: OpenIdeaLibraryRoot[] }
type LibraryScan = {
  startedAt: number
  groups: Map<string, LibraryGroup>
  done: Promise<boolean>
  settled: boolean
}
const SDK_GROUPS = new Set([
  'cargo',
  'classpath',
  'gems',
  'go',
  'goModules',
  'gradle',
  'jdk',
  'maven',
  'nodeCore',
  'nodeModules',
  'python',
  'ruby',
  'rust',
  'zig',
  'zigPackages'
])
const MAX_LIBRARY_ROOTS = 2000
const INVENTORY_TTL_MS = 180_000

async function resolveLibraryGroups(groups: readonly ReportedGroup[]): Promise<LibraryGroup[]> {
  const home = await realpath(homedir()).catch(() => homedir())
  const result: LibraryGroup[] = []
  let remaining = MAX_LIBRARY_ROOTS
  for (const group of groups) {
    if (!SDK_GROUPS.has(group.kind) || !group.name || remaining === 0) {
      continue
    }
    const roots: OpenIdeaLibraryRoot[] = []
    for (const candidate of group.roots.slice(0, remaining)) {
      const archive = candidate.path.endsWith('!')
      const path = archive ? candidate.path.slice(0, -1) : candidate.path
      if (!isAbsolute(path) || path.length > 4096) {
        continue
      }
      const canonical = await realpath(path).catch(() => null)
      if (canonical && dirname(canonical) !== canonical && !isPathInsideOrEqual(canonical, home)) {
        roots.push({ path: canonical, archive, name: candidate.name || basename(canonical) })
      }
    }
    remaining -= Math.min(remaining, group.roots.length)
    if (roots.length) {
      result.push({ kind: group.kind, name: group.name, roots })
    }
  }
  return result
}

function mergeLibraryGroups(scan: LibraryScan, groups: LibraryGroup[]) {
  for (const group of groups) {
    const key = JSON.stringify([group.kind, group.name])
    const previous = scan.groups.get(key)
    if (!previous) {
      scan.groups.set(key, group)
      continue
    }
    const roots = new Map(previous.roots.map((root) => [root.path, root]))
    for (const root of group.roots) {
      roots.set(root.path, root)
    }
    scan.groups.set(key, { ...group, roots: [...roots.values()] })
  }
}

async function waitForScan(scan: LibraryScan, budgetMs: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      scan.done,
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), budgetMs)
      })
    ])
  } finally {
    clearTimeout(timer)
  }
}

export class OpenIdeaLibraryRoots {
  private current?: LibraryScan
  private readonly typescriptRoot = join(
    process.env.OPENIDEA_SERVER_HOME || join(homedir(), '.openidea'),
    'data',
    'tools',
    'node_modules',
    'typescript',
    'lib'
  )

  private scan(server: Server, refresh = false): LibraryScan {
    if (
      this.current &&
      (!this.current.settled ||
        (!refresh && Date.now() - this.current.startedAt < INVENTORY_TTL_MS))
    ) {
      return this.current
    }
    const scan: LibraryScan = {
      startedAt: Date.now(),
      groups: new Map(),
      done: Promise.resolve(false),
      settled: false
    }
    this.current = scan
    const channel = server.outputChannel<ReportedGroup[]>((groups) => {
      void resolveLibraryGroups(groups)
        .then((resolved) => {
          if (!scan.settled) {
            mergeLibraryGroups(scan, resolved)
          }
        })
        .catch(() => {})
    })
    scan.done = server
      .invoke<ReportedGroup[]>(
        'sdk_project_libraries',
        { request: channel.id, onGroups: { $channel: channel.id } },
        null
      )
      .then(resolveLibraryGroups)
      .then((groups) => {
        scan.groups.clear()
        mergeLibraryGroups(scan, groups)
        return true
      })
      .catch(() => false)
      .finally(() => {
        scan.settled = true
        channel.dispose()
      })
    return scan
  }

  async inventory(server: Server, refresh: boolean) {
    const scan = this.scan(server, refresh)
    const complete = await waitForScan(scan, 6000)
    return { groups: [...scan.groups.values()], complete }
  }

  async permits(server: Server, path: string, archive: boolean): Promise<boolean> {
    if (!archive && /^lib(?:\.[a-z\d.-]+)?\.d\.ts$/i.test(basename(path))) {
      const managed = await realpath(this.typescriptRoot).catch(() => null)
      if (managed && relative(managed, dirname(path)) === '') {
        return true
      }
    }
    const scan = this.scan(server)
    const matches = () =>
      [...scan.groups.values()].some(({ roots }) =>
        roots.some((root) =>
          archive
            ? root.archive && relative(root.path, path) === ''
            : !root.archive && root.path !== path && isPathInsideOrEqual(root.path, path)
        )
      )
    if (!matches()) {
      await waitForScan(scan, 4000)
    }
    return matches()
  }
}
