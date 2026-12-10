import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { WEB_CLIENT_FILES_FILENAME } from './bundled-web-client-manifest'

export const WEB_CLIENT_INDEX_FILENAME = 'web-index.html'

function pathExists(filePath: string): Promise<boolean> {
  return access(filePath).then(
    () => true,
    () => false
  )
}

/** Share paired-browser bundle lookup between Electron --serve and the CLI supplying miod’s root. */
export async function findBundledWebClientRoot(appPath: string): Promise<string | undefined> {
  const roots = [
    join(appPath, 'out', 'web'),
    // Unpacked electron-vite sets appPath to out/main beside the web bundle.
    join(appPath, '..', 'web')
  ]
  for (const root of roots) {
    if (await pathExists(join(root, WEB_CLIENT_INDEX_FILENAME))) {
      return root
    }
  }
  const sharedAppPath = appPath.endsWith('.asar') ? `${appPath}.unpacked` : appPath
  const sharedRoots = [
    join(sharedAppPath, 'out', 'renderer'),
    join(sharedAppPath, '..', 'renderer')
  ]
  for (const root of sharedRoots) {
    if (
      (await pathExists(join(root, WEB_CLIENT_INDEX_FILENAME))) &&
      (await pathExists(join(root, WEB_CLIENT_FILES_FILENAME)))
    ) {
      return root
    }
  }
  return undefined
}
