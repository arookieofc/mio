import { lstat, readdir, realpath } from 'node:fs/promises'
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path'

export type ResourceKind = 'file' | 'directory' | 'missing'

export function resourcePathKey(path: string) {
  const absolute = resolve(path)
  return process.platform === 'win32' ? absolute.toLowerCase() : absolute
}

export function resourcePathContains(parent: string, path: string) {
  return path === parent || path.startsWith(parent + sep)
}

function normalizeVolume(path: string) {
  const volume = parse(path).root
  return process.platform === 'win32' ? volume.toLowerCase() + path.slice(volume.length) : path
}

function safeName(part: string) {
  return (
    part !== '..' &&
    part.toLowerCase() !== '.git' &&
    (process.platform !== 'win32' ||
      (!/[:*?"<>|]|[. ]$/.test(part) &&
        !/^(?:con|prn|aux|nul|com[1-9\u00b9\u00b2\u00b3]|lpt[1-9\u00b9\u00b2\u00b3])(?:\.|$)/i.test(
          part
        )))
  )
}

async function statIfPresent(path: string) {
  try {
    return await lstat(path)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return undefined
    }
    throw error
  }
}

export async function inspectWorkspaceResourcePath(root: string, input: string) {
  const path = resolve(input)
  const within = relative(root, path)
  if (
    !isAbsolute(input) ||
    !within ||
    isAbsolute(within) ||
    !within.split(sep).every(safeName) ||
    (process.platform === 'win32' && parse(input).root.length < 3)
  ) {
    throw new Error('Invalid workspace edit path.')
  }

  const stat = await statIfPresent(path)
  let snapshotRoot = path
  let existing = path
  let existingStat = stat
  while (!existingStat && existing !== root) {
    snapshotRoot = existing
    existing = dirname(existing)
    existingStat = await statIfPresent(existing)
  }
  const actual = normalizeVolume(await realpath(existing))
  const project = normalizeVolume(root)
  const prefix = project.endsWith(sep) ? project : project + sep
  if (actual !== normalizeVolume(existing) || (actual !== project && !actual.startsWith(prefix))) {
    throw new Error('Workspace edits cannot traverse linked folders or leave the project.')
  }
  if (existingStat?.isSymbolicLink() || (existing !== path && !existingStat?.isDirectory())) {
    throw new Error('Workspace edits cannot traverse linked folders or files.')
  }

  let kind: ResourceKind = 'missing'
  if (stat?.isFile()) {
    kind = 'file'
  } else if (stat?.isDirectory()) {
    kind = 'directory'
  } else if (stat) {
    throw new Error('Workspace edits require ordinary files and folders.')
  }
  return { path, key: resourcePathKey(path), kind, snapshotRoot }
}

export async function checkWorkspaceResourceDirectory(path: string) {
  const folders = [path]
  let count = 0
  while (folders.length) {
    const folder = folders.pop()!
    if (normalizeVolume(await realpath(folder)) !== normalizeVolume(folder)) {
      throw new Error('Workspace edits cannot traverse linked folders.')
    }
    const entries = await readdir(folder, { withFileTypes: true })
    for (const entry of entries) {
      if (
        !safeName(entry.name) ||
        (!entry.isDirectory() && !entry.isFile()) ||
        entry.isSymbolicLink()
      ) {
        throw new Error(
          'Workspace edits cannot change folders containing protected entries, links, or special files.'
        )
      }
      count++
      if (entry.isDirectory()) {
        folders.push(join(folder, entry.name))
      }
    }
  }
  return count
}
