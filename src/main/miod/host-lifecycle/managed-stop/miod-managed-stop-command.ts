// Exit 0 means JSON was printed; read its outcome. Exit 64 is invalid input, 1 is failure without exit proof.
import {
  MIOD_CANCEL_MANAGED_STOP_FLAG,
  MIOD_COMPLETE_MANAGED_STOP_FLAG,
  MIOD_MANAGED_STOP_REQUEST_FILE_FLAG,
  MiodManagedStopRequestSchema,
  type MiodManagedStopCancellation,
  type MiodManagedStopCompletion,
  type MiodManagedStopRequest
} from '../../../../shared/remote-runtime/miod-lifecycle/miod-stop-request'
import { cancelMiodManagedStop } from './miod-managed-stop-cancellation'
import { readMiodCompletedStopReceipt } from './miod-completed-stop-receipt'
import { readMiodManagedStopRequest } from './miod-managed-stop-request'
import { ZodError } from 'zod'
import {
  completeMiodManagedStop,
  type MiodManagedStopCompletionOptions
} from './miod-managed-stop-completion'

export async function runMiodManagedStopCommand(
  argv: readonly string[],
  options: MiodManagedStopCompletionOptions = {}
): Promise<MiodManagedStopCompletion> {
  const request = parseRequestArgument(argv, MIOD_COMPLETE_MANAGED_STOP_FLAG)
  const verdict = await completeMiodManagedStop(request, options)
  const retirement =
    verdict === 'exited' && request.retireIdleDaemon
      ? readMiodCompletedStopReceipt(request)?.retirement
      : undefined
  const completion: MiodManagedStopCompletion = {
    ...request,
    kind: 'miod_managed_stop_completion',
    verdict,
    receiptPersisted: verdict === 'exited',
    ...(retirement ? { retirement } : {})
  }
  process.stdout.write(`${JSON.stringify(completion)}\n`)
  return completion
}

export function runMiodManagedStopCancelCommand(
  argv: readonly string[]
): MiodManagedStopCancellation {
  const request = parseRequestArgument(argv, MIOD_CANCEL_MANAGED_STOP_FLAG)
  const cancellation: MiodManagedStopCancellation = {
    ...request,
    kind: 'miod_managed_stop_cancellation',
    outcome: cancelMiodManagedStop(request)
  }
  process.stdout.write(`${JSON.stringify(cancellation)}\n`)
  return cancellation
}

function parseRequestArgument(argv: readonly string[], flag: string): MiodManagedStopRequest {
  if (argv[0] !== flag) {
    throw new Error('miod_managed_stop_invalid_arguments')
  }
  if (argv[1] === MIOD_MANAGED_STOP_REQUEST_FILE_FLAG) {
    if (argv.length !== 3 || !argv[2]) {
      throw new Error('miod_managed_stop_invalid_arguments')
    }
    return readMiodManagedStopRequest(argv[2])
  }
  if (argv.length !== 2 || !argv[1]) {
    throw new Error('miod_managed_stop_invalid_arguments')
  }
  return MiodManagedStopRequestSchema.parse(JSON.parse(argv[1]))
}

export const MIOD_MANAGED_STOP_EXIT_VERDICT = 0
export const MIOD_MANAGED_STOP_EXIT_FAILED = 1
export const MIOD_MANAGED_STOP_EXIT_USAGE = 64

export async function runMiodManagedStopCommandAndExit(argv: readonly string[]): Promise<void> {
  let code = MIOD_MANAGED_STOP_EXIT_VERDICT
  try {
    if (argv[0] === MIOD_CANCEL_MANAGED_STOP_FLAG) {
      runMiodManagedStopCancelCommand(argv)
    } else {
      await runMiodManagedStopCommand(argv)
    }
  } catch (error) {
    console.error('miod: managed stop failed:', error)
    code =
      error instanceof ZodError ||
      error instanceof SyntaxError ||
      (error instanceof Error && error.message === 'miod_managed_stop_invalid_arguments')
        ? MIOD_MANAGED_STOP_EXIT_USAGE
        : MIOD_MANAGED_STOP_EXIT_FAILED
  }
  // Drain stdout before exit: callers read the result to EOF.
  process.stdout.write('', () => process.exit(code))
}
