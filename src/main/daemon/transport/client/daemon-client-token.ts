import { readFile } from 'node:fs/promises'

/** The daemon's auth token, or '' when it is missing so the endpoint is still probed. */
export async function readDaemonClientToken(tokenPath: string): Promise<string> {
  try {
    return (await readFile(tokenPath, 'utf-8')).trim()
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return ''
    }
    throw error
  }
}
