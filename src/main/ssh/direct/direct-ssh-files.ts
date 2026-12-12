import { notifyDirectFiles } from './direct-ssh-file-events'
import { runKeyedSerializedOperation } from '../../../shared/concurrency/keyed-serialized-operations'
import { randomUUID } from 'node:crypto'
import { posix, win32 } from 'node:path'
import { promisify } from 'node:util'
import type { SFTPWrapper } from 'ssh2'
import {
  compareDiskWritePrecondition,
  FILE_WRITE_OK,
  FILE_WRITE_UNCHANGED,
  type FileWriteDiskPrecondition,
  type FileWriteResult
} from '../../../shared/file-write/file-write-disk-precondition'
import {
  assertFileReadRange,
  fileRangePage
} from '../../filesystem/local-file-io/local-file-range-read'
import type { LocalFilesystemProvider } from '../../providers/filesystem/local-provider'
import { directConnection, remotePaths } from './direct-ssh-workspace'

function missing(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 2
}

function unsupported(): never {
  throw new Error('This file operation requires Mio Server.')
}

const MSYS_DRIVE_PATH = /^\/([A-Za-z])(\/.*)?$/

// Git Bash reports C:\code as /c/code, but Windows OpenSSH SFTP only accepts /C:/code.
async function sftpRoot(sftp: SFTPWrapper, root: string) {
  if (remotePaths(root) === win32) {
    return root.replaceAll('\\', '/')
  }
  const drive = MSYS_DRIVE_PATH.exec(root)
  if (!drive) {
    return root
  }
  const home = await promisify(sftp.realpath.bind(sftp))('.')
  return /^\/[A-Za-z]:/.test(home) ? `/${drive[1].toUpperCase()}:${drive[2] ?? '/'}` : root
}

async function authorize(sftp: SFTPWrapper, root: string, file: string, allowMissing = false) {
  const paths = remotePaths(root)
  const relative = paths.relative(root, file)
  if (
    !paths.isAbsolute(root) ||
    paths.isAbsolute(relative) ||
    relative.split(paths.sep).includes('..') ||
    (paths === win32 && relative.includes(':'))
  ) {
    throw new Error('Outside SSH workspace')
  }
  let current = await sftpRoot(sftp, root)
  const parts = relative ? relative.split(paths.sep) : []
  for (const [i, part] of parts.entries()) {
    current = posix.join(current, part)
    const attrs = await promisify(sftp.lstat.bind(sftp))(current).catch((error: unknown) => {
      if (allowMissing && i === parts.length - 1 && missing(error)) {
        return null
      }
      throw error
    })
    if (attrs?.isSymbolicLink()) {
      throw new Error('SSH workspace symlinks cannot be followed')
    }
  }
  return current
}

async function withFiles<T>(id: string, task: (sftp: SFTPWrapper) => Promise<T>): Promise<T> {
  const sftp = await directConnection(id).sftp()
  const timer = setTimeout(() => sftp.end(), 60_000)
  try {
    return await task(sftp)
  } catch (error) {
    if (missing(error)) {
      throw Object.assign(new Error('SSH file not found'), { code: 'ENOENT' })
    }
    throw error
  } finally {
    clearTimeout(timer)
    sftp.end()
  }
}

async function readBytes(
  sftp: SFTPWrapper,
  path: string,
  limit: number,
  offset = 0,
  chunk = false
) {
  const stat = await promisify(sftp.stat.bind(sftp))(path)
  if (!stat.isFile()) {
    throw new Error('Expected a regular SSH file')
  }
  if (!chunk && stat.size > limit) {
    throw new Error('file_too_large')
  }
  const size = Math.min(limit, Math.max(0, stat.size - offset))
  const bytes = Buffer.alloc(size)
  if (size) {
    const handle = await promisify(sftp.open.bind(sftp))(path, 'r')
    try {
      let position = 0
      while (position < size) {
        const count = await new Promise<number>((resolve, reject) =>
          sftp.read(
            handle,
            bytes,
            position,
            Math.min(32768, size - position),
            offset + position,
            (err, n) => (err ? reject(err) : resolve(n))
          )
        )
        if (!count) {
          throw new Error('SSH file changed while reading')
        }
        position += count
      }
    } finally {
      await promisify(sftp.close.bind(sftp))(handle)
    }
  }
  return { bytes, size: stat.size }
}

export function readDirectFile(id: string, root: string, file: string, limit: number) {
  return withFiles(
    id,
    async (sftp) => (await readBytes(sftp, await authorize(sftp, root, file), limit)).bytes
  )
}

export function readDirectChunk(
  id: string,
  root: string,
  file: string,
  offset: number,
  length: number
) {
  assertFileReadRange(offset, length)
  return withFiles(id, async (sftp) => {
    const { bytes, size } = await readBytes(
      sftp,
      await authorize(sftp, root, file),
      length,
      offset,
      true
    )
    return fileRangePage(bytes, offset, size)
  })
}

async function saveText(
  sftp: SFTPWrapper,
  path: string,
  content: string,
  precondition?: FileWriteDiskPrecondition
): Promise<FileWriteResult> {
  const attrs = await promisify(sftp.lstat.bind(sftp))(path).catch((error: unknown) => {
    if (missing(error)) {
      return null
    }
    throw error
  })
  if (attrs && !attrs.isFile()) {
    throw new Error('Expected a regular SSH file')
  }
  const temp = posix.join(posix.dirname(path), `.mio-${randomUUID()}.tmp`)
  const write = (file: string) =>
    new Promise<void>((resolve, reject) =>
      sftp.writeFile(
        file,
        Buffer.from(content),
        { flag: 'wx', mode: attrs ? attrs.mode & 0o777 : 0o600 },
        (err) => (err ? reject(err) : resolve())
      )
    )
  if (!attrs && precondition && !precondition.allowMissing) {
    return { ok: false, diskConflict: 'missing' }
  }
  let renamed = false
  try {
    await write(temp)
    if (attrs && precondition) {
      const current = (await readBytes(sftp, path, 16 * 1024 * 1024)).bytes.toString('utf8')
      const result = compareDiskWritePrecondition(precondition, current, content)
      if (result === 'identical') {
        return FILE_WRITE_UNCHANGED
      }
      if (result) {
        return { ok: false, diskConflict: result }
      }
    }
    const rename = attrs ? sftp.ext_openssh_rename : sftp.rename
    await promisify(rename.bind(sftp))(temp, path)
    renamed = true
    return FILE_WRITE_OK
  } finally {
    if (!renamed) {
      await promisify(sftp.unlink.bind(sftp))(temp).catch(() => undefined)
    }
  }
}

const writes = new Map<string, Promise<void>>()

export function directFilesystem(id: string, root: string): LocalFilesystemProvider {
  const write: LocalFilesystemProvider['writeFileWithDiskPrecondition'] = (
    file,
    content,
    precondition
  ) => {
    const connection = directConnection(id)
    const generation = connection.getConnectGeneration()
    const key = JSON.stringify([id, remotePaths(root).normalize(file).toLowerCase()])
    return runKeyedSerializedOperation(writes, key, () => {
      if (connection !== directConnection(id) || generation !== connection.getConnectGeneration()) {
        throw new Error('SSH connection changed')
      }
      return withFiles(id, async (sftp) =>
        saveText(sftp, await authorize(sftp, root, file, true), content, precondition)
      ).then((result) => {
        if (result === FILE_WRITE_OK) {
          notifyDirectFiles(id, root, { kind: 'update', absolutePath: file })
        }
        return result
      })
    })
  }
  const mkdir = (path: string) =>
    withFiles(id, async (sftp) =>
      promisify(sftp.mkdir.bind(sftp))(await authorize(sftp, root, path, true))
    )
  const binary = (path: string, base64: string, append = false) =>
    withFiles(id, async (sftp) => {
      const target = await authorize(sftp, root, path, true)
      await new Promise<void>((resolve, reject) =>
        sftp.writeFile(
          target,
          Buffer.from(base64, 'base64'),
          { flag: append ? 'a' : 'wx' },
          (err) => (err ? reject(err) : resolve())
        )
      )
    })
  return {
    readDir: (dir, options) =>
      withFiles(id, async (sftp) => {
        const entries = await promisify(sftp.readdir.bind(sftp))(await authorize(sftp, root, dir))
        return entries
          .filter((entry) => entry.filename !== '.' && entry.filename !== '..')
          .map(({ filename, attrs }) => ({
            name: filename,
            isDirectory: attrs.isDirectory(),
            isSymlink: attrs.isSymbolicLink(),
            ...(options?.includeModifiedTime ? { modifiedAtMs: attrs.mtime * 1000 } : {})
          }))
      }),
    stat: (file) =>
      withFiles(id, async (sftp) => {
        const attrs = await promisify(sftp.stat.bind(sftp))(await authorize(sftp, root, file))
        return {
          type: attrs.isDirectory() ? ('directory' as const) : ('file' as const),
          size: attrs.size,
          mtime: attrs.mtime * 1000
        }
      }),
    writeFileWithDiskPrecondition: write,
    writeFile: async (file, content) => {
      await write(file, content, undefined)
    },
    writeFileBase64: binary,
    writeFileBase64Chunk: binary,
    createFile: (file) => binary(file, ''),
    createDir: mkdir,
    createDirNoClobber: mkdir,
    renameNoClobber: (from, to) =>
      withFiles(id, async (sftp) => {
        if (!remotePaths(root).relative(root, from)) {
          throw new Error('Cannot rename project root')
        }
        return promisify(sftp.rename.bind(sftp))(
          await authorize(sftp, root, from),
          await authorize(sftp, root, to, true)
        )
      }),
    deletePath: (path) =>
      withFiles(id, async (sftp) => {
        if (!remotePaths(root).relative(root, path)) {
          throw new Error('Cannot delete project root')
        }
        const target = await authorize(sftp, root, path)
        const stat = await promisify(sftp.stat.bind(sftp))(target)
        const remove = stat.isDirectory() ? sftp.rmdir : sftp.unlink
        await promisify(remove.bind(sftp))(target)
      }),
    copy: unsupported,
    readDocPreviewFile: unsupported,
    readDocPreviewFileChunk: unsupported,
    search: unsupported,
    listMarkdownDocuments: unsupported
  }
}
