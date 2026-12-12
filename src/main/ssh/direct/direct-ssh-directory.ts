import { win32 } from 'node:path'
import type { DirEntry } from '../../../shared/file-listing/directory-entry'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { runSshDirectoryCommand } from '../filesystem/ssh-remote-directory-browse'
import { directConnection, directShellCommand, remotePaths } from './direct-ssh-workspace'

export const MSYS_DRIVE_PATH = /^\/([A-Za-z])(\/.*)?$/

export function workspaceParts(root: string, file: string) {
  const paths = remotePaths(root)
  const relative = paths.relative(root, file)
  const parts = relative ? relative.split(paths.sep) : []
  if (
    !paths.isAbsolute(root) ||
    paths.isAbsolute(relative) ||
    relative.includes('\0') ||
    parts.includes('..') ||
    (paths === win32 && relative.includes(':'))
  ) {
    throw new Error('Outside SSH workspace')
  }
  return parts
}

// Some Windows SSH shells answer SFTP INIT but stall on the next packet.
export async function readDriveDirectory(id: string, root: string, dir: string, modified = false) {
  const parts = workspaceParts(root, dir)
  const connection = directConnection(id)
  const generation = connection.getConnectGeneration()
  const command = directShellCommand(
    root,
    [
      'case "$(uname -s)" in Windows_NT*|MSYS*|MINGW*|CYGWIN*) ;; *) printf unsupported; exit 0 ;; esac',
      'command -v find >/dev/null || { printf unsupported; exit 0; }',
      `set -- ${parts.map((part) => quotePosixShell(`./${part}`)).join(' ')}`,
      'for part do',
      '  case "$part" in *\\\\*|*:*|*" "|*.) echo "Invalid SSH directory name" >&2; exit 1 ;; esac',
      '  if [ -L "$part" ]; then echo "SSH workspace symlinks cannot be followed" >&2; exit 1; fi',
      '  cd -P "$part" || exit 1',
      'done',
      "LC_NUMERIC=C find . -mindepth 1 -maxdepth 1 -printf '%y%T@/%f\\0'"
    ].join('\n')
  )
  const output = await runSshDirectoryCommand(connection, command)
  if (directConnection(id) !== connection || connection.getConnectGeneration() !== generation) {
    throw new Error('SSH connection changed. Retry loading the directory.')
  }
  if (output === 'unsupported') {
    return null
  }
  return parseDriveDirectory(output, modified)
}

function parseDriveDirectory(output: string, modified: boolean) {
  const entries: DirEntry[] = []
  const rows = output.split('\0')
  if (rows.pop() !== '') {
    throw new Error('Incomplete SSH directory listing')
  }
  for (const row of rows) {
    const match = /^([a-z])(-?\d+(?:\.\d+)?)\/([^/\\:]+)$/.exec(row)
    if (!match || match[3] === '.' || match[3] === '..') {
      throw new Error('Invalid SSH directory listing')
    }
    const [, kind, seconds, name] = match
    entries.push({
      name,
      isDirectory: kind === 'd',
      isSymlink: kind === 'l',
      ...(modified ? { modifiedAtMs: Math.trunc(Number(seconds) * 1000) } : {})
    })
  }
  return entries
}
