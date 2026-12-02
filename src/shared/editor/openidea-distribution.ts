/** The headless host, its build cache and deployed runtimes must refer to the same upstream revision. */
export const OPENIDEA_REVISION = '31a800e55c196f192e093bcc634690ba03137efd'

export const OPENIDEA_PROTOCOL = 4

export function openIdeaPrebuildName(target: string): string {
  return `openidea-server-${OPENIDEA_REVISION}-${target}.tar.gz`
}

export function openIdeaCargoInstallArgs(install: string, target: string): string[] {
  return [
    'install',
    '--locked',
    '--git',
    'https://github.com/arookieofc/openidea.git',
    '--rev',
    OPENIDEA_REVISION,
    '--target',
    target,
    '--bin',
    'openidea-server',
    '--root',
    install,
    'ide-host'
  ]
}

export function openIdeaServerArtifact(windows: boolean): string {
  return `openidea/${OPENIDEA_REVISION}/bin/openidea-server${windows ? '.exe' : ''}`
}
