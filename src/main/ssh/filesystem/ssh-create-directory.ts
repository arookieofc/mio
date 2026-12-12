import { runKeyedSerializedOperation } from '../../../shared/concurrency/keyed-serialized-operations'
import { isWindowsAbsolutePathLike } from '../../../shared/file-access/cross-platform-path'
import type { SshFolderCreation } from '../../../shared/remote-runtime/ssh/ssh-folder-creation'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { quotePowerShellLiteral } from '../../../shared/shell/launch/powershell-native-argument'
import type { SshConnectionManager } from '../connection/ssh-connection-manager'
import { directShellCommand } from '../direct/direct-ssh-workspace'
import { execCommand, isSshCommandExitError } from '../remote-exec/remote-exec-command'

const pendingWindowsCreates = new Map<string, Promise<void>>()

// Use the browsing shell's namespace, including MSYS /c paths that SFTP may not map.
export async function createSshDirectory(
  manager: SshConnectionManager | null,
  { targetId, dirPath, name }: { targetId: string; dirPath: string; name: string }
): Promise<SshFolderCreation> {
  const connection = manager?.getConnection(targetId)
  if (connection?.getState().status !== 'connected') {
    throw new Error('SSH host disconnected')
  }
  const generation = connection.getConnectGeneration()
  const windows = isWindowsAbsolutePathLike(dirPath)
  const command = windows
    ? `
      $name = ${quotePowerShellLiteral(name)}
      try { New-Item -ItemType Directory -Path . -Name $name -ErrorAction Stop | Out-Null }
      catch {
        if (Test-Path -LiteralPath $name) { exit 17 }
        if ($_.Exception -is [UnauthorizedAccessException]) { exit 13 }
        exit 1
      }`
    : `name=${quotePosixShell(`./${name}`)}
       if ! command mkdir "$name"; then
         if [ -e "$name" ] || [ -L "$name" ]; then exit 17; fi
         if [ ! -w . ]; then exit 13; fi
         exit 1
       fi`
  const isCurrent = () =>
    manager?.getConnection(targetId) === connection &&
    connection.getConnectGeneration() === generation
  const create = async () => {
    if (!isCurrent()) {
      throw new Error('SSH connection changed')
    }
    await execCommand(connection, directShellCommand(dirPath, command), {
      wrapCommand: !windows,
      timeoutMs: 15_000
    })
  }
  try {
    if (windows) {
      // Concurrent PowerShell New-Item calls can both report success for the same directory.
      const key = JSON.stringify([targetId, dirPath.toLowerCase(), name.toLowerCase()])
      await runKeyedSerializedOperation(pendingWindowsCreates, key, create)
    } else {
      await create()
    }
  } catch (error) {
    if (isSshCommandExitError(error)) {
      if (error.exitCode === 17) {
        return { status: 'exists' }
      }
      if (error.exitCode === 13) {
        return { status: 'denied' }
      }
    }
    return { status: 'failed' }
  }
  if (!isCurrent()) {
    throw new Error('SSH connection changed')
  }
  return { status: 'created' }
}
