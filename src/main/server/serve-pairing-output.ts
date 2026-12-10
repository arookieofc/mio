/** Keep desktop --serve and miod readiness stdout consistent. */
import { stat } from 'node:fs/promises'
import { isAbsolute } from 'node:path'

export async function renderServePairingQr(pairingUrl: string): Promise<string | null> {
  // Defer qrcode parsing until pairing is actually used.
  const QRCode = await import('qrcode')
  try {
    return await QRCode.toString(pairingUrl, { type: 'terminal', small: true })
  } catch {
    try {
      return await QRCode.toString(pairingUrl, { type: 'utf8' })
    } catch {
      return null
    }
  }
}

/** The recipe line names this root, so it must be a real absolute directory. */
export async function assertServeProjectRoot(projectRoot: string): Promise<string> {
  if (!isAbsolute(projectRoot)) {
    throw new Error(`--serve-project-root must be absolute: ${projectRoot}`)
  }
  if (!(await stat(projectRoot)).isDirectory()) {
    throw new Error(`--serve-project-root must be a directory: ${projectRoot}`)
  }
  return projectRoot
}
