export function getMioCliCommandNameForPlatform(platform: NodeJS.Platform): string {
  return platform === 'win32' ? 'mio.cmd' : 'mio'
}
