/** The headless host, its build cache and deployed runtimes must refer to the same upstream revision. */
export const OPENIDEA_REVISION = '39fa472539043cd4aedd94141818c786c0f4706b'

export const OPENIDEA_PROTOCOL = 4

export function openIdeaServerArtifact(windows: boolean): string {
  return `openidea/${OPENIDEA_REVISION}/bin/openidea-server${windows ? '.exe' : ''}`
}
