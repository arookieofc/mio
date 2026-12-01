import { join } from 'node:path'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'

/**
 * Electron-style hosts publish `resourcesPath`; Tauri and plain Node hosts do not,
 * so their bundled binaries live under the app root the environment reports.
 */
function packagedResourcesRoot(appPath: string): string {
  const resourcesPath = 'resourcesPath' in process ? process.resourcesPath : undefined
  return typeof resourcesPath === 'string' && resourcesPath.length > 0 ? resourcesPath : appPath
}

export function resolveProviderExecPath(platform: NodeJS.Platform = process.platform): string {
  const app = getAppEnvironment()
  if (!app.isPackaged()) {
    return join(
      app.getAppPath(),
      'native/provider-exec/.build',
      `${platform}-${process.arch}`,
      'orca-provider-exec'
    )
  }
  const resourcesRoot = packagedResourcesRoot(app.getAppPath())
  return platform === 'darwin'
    ? join(resourcesRoot, '..', 'MacOS', 'orca-provider-exec')
    : join(resourcesRoot, 'bin', 'orca-provider-exec')
}
