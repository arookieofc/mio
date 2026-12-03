import { basename } from 'node:path'
import { RuntimeClientError } from '../../runtime/connection/types'

export function resolveCompatibilityCliCommand(): 'mio' | 'mio-dev' {
  const configured = process.env.MIO_CLI_COMMAND
  if (configured === 'mio' || configured === 'mio-dev') {
    return configured
  }
  return 'mio'
}

export function resolvePackagedWindowsCompatibilityCommand(): 'mio' | undefined {
  if (process.env.MIO_WINDOWS_PACKAGED_CLI_LAUNCHER !== '1') {
    return undefined
  }
  const command = process.env.MIO_CLI_COMMAND
  if (command === 'mio') {
    return command
  }
  throw new RuntimeClientError(
    'invalid_argument',
    'The packaged Mio launcher did not provide a valid resume command. No question was created.'
  )
}

export async function flushOrchestrationStdout(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    process.stdout.write('', (error) => {
      if (error) {
        reject(error)
      } else {
        resolve()
      }
    })
  })
}

export function isDevCliInvocation(): boolean {
  return (
    process.env.MIO_DEV_CLI_INVOCATION === '1' ||
    (process.env.MIO_USER_DATA_PATH?.includes('mio-dev') ?? false)
  )
}

// A Linux terminal can advertise its own launcher via MIO_CLI_COMMAND.
export function resolveInvokedCliCommand(): string {
  if (process.platform !== 'linux') {
    return 'mio'
  }
  const configured = process.env.MIO_CLI_COMMAND?.trim()
  if (configured) {
    return basename(configured)
  }
  if (isDevCliInvocation()) {
    return 'mio-dev'
  }
  return 'mio'
}
