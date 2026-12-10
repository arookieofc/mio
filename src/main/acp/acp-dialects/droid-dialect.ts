import type { ToolCallUpdate } from '../generated/acp-protocol.generated'
import { withAcpShellResult } from '../protocol/acp-tool-content'
import type { AcpDialect } from './acp-dialect'
import { droidToolSubagents } from './droid-subagents'

const SHELL_EXIT_LINE = /(?:^|\n)\[Process exited with code (-?\d+)\]$/u
const SHELL_FAILURE_LINE = /^Error: Command failed \(exit code: -?\d+\)(?:\n|$)/u
const SHELL_SILENT_SUCCESS = 'Command completed successfully'

// Execute's result is one string: output, then an exit line; a failure also opens with an error line.
export function droidShellResult(output: string): { stdout: string; exitCode: number } | null {
  const exit = SHELL_EXIT_LINE.exec(output)
  if (!exit) {
    return null
  }
  // Trimmed by hand: a regex over a long run of blank lines backtracks quadratically.
  let end = exit.index
  while (end > 0 && output[end - 1] === '\n') {
    end--
  }
  const stdout = output.slice(0, end).replace(SHELL_FAILURE_LINE, '')
  return { stdout: stdout === SHELL_SILENT_SUCCESS ? '' : stdout, exitCode: Number(exit[1]) }
}

// The result string is repeated as a text block.
function normalizeToolUpdate(update: ToolCallUpdate): ToolCallUpdate {
  const output = update.rawOutput
  if (typeof output !== 'string' || (update.status !== 'completed' && update.status !== 'failed')) {
    return update
  }
  const shell = droidShellResult(output)
  return shell ? withAcpShellResult(update, shell, output) : update
}

export const DROID_ACP_DIALECT: AcpDialect = {
  clientCapabilities: { elicitation: { form: {} } },
  normalizeToolUpdate,
  toolSubagents: droidToolSubagents,
  // Droid's commands are all skills: its own, the user's and the project's.
  skillDescription: ({ description }) => description
}
