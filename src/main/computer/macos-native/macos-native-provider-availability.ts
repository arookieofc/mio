import { resolveMacOSComputerUseExecutablePath } from './macos-native-provider-paths'
import { isMacOS13OrNewer } from './macos-native-provider-transport'

export async function shouldUseMacOSNativeProvider(): Promise<boolean> {
  return (
    process.platform === 'darwin' &&
    isMacOS13OrNewer() &&
    (await resolveMacOSComputerUseExecutablePath()) !== null
  )
}
