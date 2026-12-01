import { invokeNative } from './tauri-native-host'

export type WorkflowCommandResult = {
  passed: boolean
  exitCode: number
  output: string
}

export function runLocalWorkflowCommand(input: {
  workdir: string
  command: string
  shell?: string | null
  timeoutSecs?: number | null
}): Promise<WorkflowCommandResult> {
  return invokeNative<WorkflowCommandResult>('poc_run_workflow_command', {
    args: {
      workdir: input.workdir,
      command: input.command,
      shell: input.shell ?? null,
      timeoutSecs: input.timeoutSecs ?? null
    }
  })
}
