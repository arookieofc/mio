import { hostWorktreeTarget } from '../../../shared/worktree/host-qualified-identity'
import { randomUUID } from 'node:crypto'
import { posix, win32 } from 'node:path'
import { isWindowsAbsolutePathLike } from '../../../shared/file-access/cross-platform-path'
import {
  getRepoExecutionHostId,
  isOwnedSshTargetId,
  toSshExecutionHostId
} from '../../../shared/execution-host/execution-host'
import { DEFAULT_REPO_BADGE_COLOR } from '../../../shared/repository/appearance/repo-badge-color'
import type { Repo } from '../../../shared/repository/repo-types'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { quotePowerShellLiteral } from '../../../shared/shell/launch/powershell-native-argument'
import { getRepoMainWorktreeId } from '../../../shared/worktree/id'
import type { RuntimeStore } from '../../runtime/construction/runtime-store-contract'
import { SshHostNotServedError } from '../../providers/ssh-host-not-served-error'
import { getSshConnectionManager, getSshTargetRegistryStore } from '../targets/ssh-target-registry'
import { isRuntimeOwnedSshTarget } from '../targets/ssh-target-runtime-ownership'
import { browseSshDirectory } from '../filesystem/ssh-remote-directory-browse'
import { execCommand, isSshCommandExitError } from '../remote-exec/remote-exec-command'
import { powerShellCommand } from '../remote-exec/ssh-remote-powershell'

export function isDirectSshTarget(id: string): boolean {
  const target = getSshTargetRegistryStore()?.getTarget(id)
  return (
    !!target && !target.miodFence && !isOwnedSshTargetId(id) && !isRuntimeOwnedSshTarget(target)
  )
}

export function directConnection(id: string) {
  const connection = getSshConnectionManager()?.getConnection(id)
  if (!isDirectSshTarget(id) || connection?.getState().status !== 'connected') {
    throw new SshHostNotServedError(id, 'Connect the SSH host to use this project.')
  }
  return connection
}

export function remotePaths(root: string) {
  return isWindowsAbsolutePathLike(root) ? win32 : posix
}

export function directShellCommand(root: string, command: string, interactive = false) {
  if (remotePaths(root) === win32) {
    return powerShellCommand(
      [
        "$ErrorActionPreference = 'Stop'",
        '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
        `Set-Location -LiteralPath ${quotePowerShellLiteral(root)}`,
        command,
        interactive ? '' : 'if ($null -ne $LASTEXITCODE) {exit $LASTEXITCODE}'
      ].join('\n')
    )
  }
  return `cd ${quotePosixShell(root)} || exit 1\n${command}`
}

export function runDirectCommand(
  id: string,
  root: string,
  command: string,
  options?: { signal?: AbortSignal; timeoutMs?: number; onStderr?: (data: string) => void }
) {
  return execCommand(directConnection(id), directShellCommand(root, command), {
    ...options,
    wrapCommand: remotePaths(root) !== win32
  })
}

export function directGit(id: string, root: string, args: readonly string[]) {
  const quote = remotePaths(root) === win32 ? quotePowerShellLiteral : quotePosixShell
  return runDirectCommand(id, root, `git --no-pager ${args.map((arg) => quote(arg)).join(' ')}`)
}

export type DirectSshProjectRequest = {
  connectionId: string
  remotePath: string
  displayName?: string
  kind?: 'git' | 'folder'
}

export async function registerDirectProject(
  store: RuntimeStore,
  args: DirectSshProjectRequest
): Promise<Repo> {
  const { connectionId, remotePath, kind = 'git' } = args
  const connection = directConnection(connectionId)
  const generation = connection.getConnectGeneration()
  const listing = await browseSshDirectory(getSshConnectionManager(), connectionId, remotePath)
  const paths = listing.pathFlavor === 'win32' ? win32 : posix
  let root = listing.resolvedPath
  if (kind === 'git') {
    // An empty folder has no .git entry. rev-parse would silently select an ancestor checkout.
    if (listing.entries.length === 0) {
      throw new Error('Not a valid git repository')
    }
    try {
      root = (await directGit(connectionId, root, ['rev-parse', '--show-toplevel'])).replace(
        /\r?\n$/,
        ''
      )
    } catch (error) {
      if (
        isSshCommandExitError(error) &&
        error.exitCode === 128 &&
        /not a git repository/i.test(error.message)
      ) {
        throw new Error('Not a valid git repository')
      }
      throw error
    }
  }
  if (!paths.isAbsolute(root) || /[\r\n\0]/.test(root)) {
    throw new Error('Invalid SSH project root')
  }
  root = paths.normalize(root)
  if (
    directConnection(connectionId) !== connection ||
    connection.getConnectGeneration() !== generation
  ) {
    throw new Error('SSH connection changed')
  }
  const executionHostId = toSshExecutionHostId(connectionId)
  const existing = store
    .getRepos()
    .find(
      (repo) =>
        getRepoExecutionHostId(repo) === executionHostId && paths.relative(repo.path, root) === ''
    )
  if (existing) {
    if (existing.directSsh) {
      return existing
    }
    return store.updateRepo(existing, { directSsh: true }) ?? existing
  }
  const repo: Repo = {
    id: randomUUID(),
    path: root,
    directSsh: true,
    connectionId,
    executionHostId,
    kind,
    displayName: args.displayName?.trim() || paths.basename(root) || root,
    badgeColor: DEFAULT_REPO_BADGE_COLOR,
    addedAt: Date.now()
  }
  store.addRepo(repo)
  store.setWorktreeMeta(
    hostWorktreeTarget({ id: getRepoMainWorktreeId(repo), hostId: executionHostId }),
    {}
  )
  return store.getRepo(repo.id) ?? repo
}
