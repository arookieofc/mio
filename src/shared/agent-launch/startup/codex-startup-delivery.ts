import { recognizeAgentProcessFromCommandLine } from '../../agent-status/process/agent-process-recognition'
import { forEachCommandLineToken } from '../../agent-status/process/agent-command-line-entrypoint'
import { shellReadyMarkerComesFromLineEditor } from '../../terminal/output/shell-ready-marker-timing'
import { unwrapCodexStartupImageCommand } from './codex-startup-image-command'

export type StartupCommandDelivery = 'fast' | 'shell-ready'

export function hasCodexNativeDraftFlag(command: string | null | undefined): boolean {
  if (recognizeAgentProcessFromCommandLine(command)?.agent !== 'codex' || !command) {
    return false
  }
  let index = 0
  let hasPrefill = false
  forEachCommandLineToken(unwrapCodexStartupImageCommand(command), (value, startsQuoted) => {
    if (index > 0 && !startsQuoted && (value === '--prefill' || value.startsWith('--prefill='))) {
      hasPrefill = true
    }
    index += 1
  })
  return hasPrefill
}

export function isCodexStartupCommand(command: string | null | undefined): boolean {
  return recognizeAgentProcessFromCommandLine(command)?.agent === 'codex'
}

export function shouldUseShellReadyStartupDelivery(args: {
  command: string | null | undefined
  startupCommandDelivery?: StartupCommandDelivery
  /** Plain Codex waits for line-editor handshake markers to avoid an early launch write echoing twice; use the deciding side’s shell when known. */
  shellPath?: string
}): boolean {
  return (
    args.startupCommandDelivery === 'shell-ready' ||
    hasCodexNativeDraftFlag(args.command) ||
    (args.shellPath !== undefined &&
      shellReadyMarkerComesFromLineEditor(args.shellPath) &&
      isCodexStartupCommand(args.command))
  )
}
