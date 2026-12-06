import { constants } from 'node:fs'
import { access, chmod } from 'node:fs/promises'

/** pnpm skips agent-browser's postinstall, which is what marks its tarball binaries executable. */
export async function ensureDependencyBinaryExecutable(path: string): Promise<void> {
  if (process.platform === 'win32') {
    return
  }
  try {
    await access(path, constants.X_OK)
  } catch {
    await chmod(path, 0o755)
  }
}
