import { dirname, relative, resolve, sep } from 'node:path'
import {
  checkWorkspaceResourceDirectory,
  inspectWorkspaceResourcePath,
  resourcePathContains,
  resourcePathKey,
  type ResourceKind
} from './openidea-resource-path'

type InitialPath = Awaited<ReturnType<typeof inspectWorkspaceResourcePath>>
type Change = {
  path: string
  key: string
  directory: boolean
  after: ResourceKind
  movedFrom?: string
}

export function workspaceResourcePathPlan(root: string, directories: boolean) {
  const rootKey = resourcePathKey(root)
  const observed = new Map<string, Promise<InitialPath>>()
  const touched = new Map<string, InitialPath>()
  const changes: Change[] = []
  const createdParents = new Map<string, string>()

  function observe(path: string) {
    // Validate literal spelling before merging Windows comparison keys.
    const existing = observed.get(path)
    if (existing) {
      return existing
    }
    const read = inspectWorkspaceResourcePath(root, path)
    observed.set(path, read)
    return read
  }

  async function touch(path: string) {
    const initial = await observe(path)
    touched.set(initial.key, initial)
    return initial
  }

  async function kindAt(path: string): Promise<ResourceKind> {
    const key = resourcePathKey(path)
    for (const change of changes) {
      if (key === change.key || (change.directory && resourcePathContains(change.key, key))) {
        return change.movedFrom
          ? (await observe(resolve(change.movedFrom, relative(change.path, path)))).kind
          : change.after
      }
    }
    return createdParents.has(key) ? 'directory' : (await observe(path)).kind
  }

  function ensureDirectoryPreview() {
    if (!directories) {
      throw new Error('Update the editor to preview directory changes in this workspace edit.')
    }
  }

  function claim(path: InitialPath) {
    if (
      relative(root, path.path)
        .split(sep)
        .some((part) => part.toLowerCase() === 'assets')
    ) {
      throw new Error('Workspace resource edits cannot change Unity asset paths.')
    }
    if (
      changes.some(
        (change) =>
          resourcePathContains(change.key, path.key) || resourcePathContains(path.key, change.key)
      )
    ) {
      throw new Error('Workspace resource operations cannot overlap.')
    }
  }

  async function parentsFor(path: string) {
    const create: string[] = []
    let parent = dirname(path)
    while (resourcePathKey(parent) !== rootKey) {
      const kind = await kindAt(parent)
      if (kind === 'directory') {
        break
      }
      if (kind !== 'missing') {
        throw new Error('A workspace edit would create a file inside a regular file.')
      }
      ensureDirectoryPreview()
      await touch(parent)
      create.push(parent)
      parent = dirname(parent)
    }
    for (const folder of create) {
      createdParents.set(resourcePathKey(folder), folder)
    }
    return create.toReversed()
  }

  async function verifyDirectory(path: string, kind: ResourceKind) {
    if (kind !== 'directory') {
      return 0
    }
    ensureDirectoryPreview()
    return checkWorkspaceResourceDirectory(path)
  }

  return {
    async requireFile(input: string) {
      const { path } = await touch(input)
      if ((await kindAt(path)) !== 'file') {
        throw new Error('A workspace edit writes to a file that does not exist at that step.')
      }
      return path
    },
    async create(input: string) {
      const target = await touch(input)
      claim(target)
      if ((await kindAt(target.path)) !== 'missing') {
        throw new Error('A workspace edit destination already exists.')
      }
      const parents = await parentsFor(target.path)
      changes.push({ path: target.path, key: target.key, directory: false, after: 'file' })
      return { path: target.path, parents }
    },
    async move(source: string, destination: string) {
      const from = await touch(source)
      const to = await touch(destination)
      claim(from)
      claim(to)
      const before = await kindAt(from.path)
      if (
        before === 'missing' ||
        (await kindAt(to.path)) !== 'missing' ||
        resourcePathContains(from.key, to.key)
      ) {
        throw new Error(
          'A workspace edit source is missing or its destination already exists or overlaps.'
        )
      }
      const directory = before === 'directory'
      await verifyDirectory(from.path, before)
      const parents = await parentsFor(to.path)
      changes.push(
        { path: from.path, key: from.key, directory, after: 'missing' },
        { path: to.path, key: to.key, directory, after: before, movedFrom: from.path }
      )
      return { from: from.path, to: to.path, directory, parents }
    },
    async remove(input: string, recursive: boolean) {
      const source = await touch(input)
      claim(source)
      const before = await kindAt(source.path)
      if (before === 'missing') {
        throw new Error('A workspace edit source is missing.')
      }
      const count = await verifyDirectory(source.path, before)
      if (count && !recursive) {
        throw new Error('Deleting a populated folder requires a recursive workspace edit.')
      }
      const directory = before === 'directory'
      changes.push({ path: source.path, key: source.key, directory, after: 'missing' })
      return { path: source.path, directory }
    },
    async finalize(preconditions: readonly { path: string; hash: string }[]) {
      const candidates = new Map(
        [...touched.values()].map(({ snapshotRoot }) => [
          resourcePathKey(snapshotRoot),
          snapshotRoot
        ])
      )
      // The native transaction captures the first missing ancestor or outermost edited folder.
      const roots = new Map(
        [...candidates].filter(([key]) => {
          let parent = dirname(key)
          while (parent !== rootKey) {
            if (candidates.has(parent)) {
              return false
            }
            parent = dirname(parent)
          }
          return true
        })
      )
      const checked = new Set<string>()
      for (const condition of preconditions) {
        const { key } = await observe(condition.path)
        if (!condition.hash || !roots.has(key) || checked.has(key)) {
          throw new Error('Workspace edit fingerprint does not match the preview.')
        }
        checked.add(key)
      }
      if (checked.size !== roots.size) {
        throw new Error('Edit preview is missing a file version.')
      }
      const expected = await Promise.all(
        [...touched.values()].map(async (entry) => ({ ...entry, after: await kindAt(entry.path) }))
      )
      return {
        roots,
        affectsResource(path: string) {
          const key = resourcePathKey(path)
          return (
            changes.some(
              (change) =>
                key === change.key || (change.directory && resourcePathContains(change.key, key))
            ) || [...createdParents.keys()].some((parent) => resourcePathContains(parent, key))
          )
        },
        async checkPaths(applied: boolean) {
          for (const entry of expected) {
            const current = await inspectWorkspaceResourcePath(root, entry.path)
            if (current.kind !== (applied ? entry.after : entry.kind)) {
              throw new Error('The edit target moved. Refresh the preview.')
            }
            if (current.kind === 'directory' && roots.has(current.key)) {
              await checkWorkspaceResourceDirectory(current.path)
            }
          }
        }
      }
    }
  }
}
