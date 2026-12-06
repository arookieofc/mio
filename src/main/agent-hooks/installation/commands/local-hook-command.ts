import { wrapPosixHookCommand } from './posix-hook-command'
import { wrapWindowsBatchHookCommand } from './windows-direct-cmd-hook-command'

export function wrapLocalHookCommand(scriptPath: string): string {
  return process.platform === 'win32'
    ? wrapWindowsBatchHookCommand(scriptPath)
    : wrapPosixHookCommand(scriptPath)
}
