// Provenance parsing of plugin Git sources: host/owner identity for the install trust checks.
import {
  OFFICIAL_MARKETPLACE_OWNER,
  OFFICIAL_MARKETPLACE_REPOSITORY,
  OFFICIAL_PLUGIN_PUBLISHER
} from './plugin-official-identity'

export type GitRepositoryIdentity = {
  host: string
  owner: string
  repository: string
  /** Every path segment, so a GitLab subgroup move is a different repository. */
  path: string
}

// Why only these: a self-hosted server may serve `team/Plugin` and `team/plugin` as two repositories.
const CASE_INSENSITIVE_GIT_HOSTS = new Set(['github.com', 'gitlab.com', 'bitbucket.org'])

/** Extracts the host and first owner segment from the HTTPS/SSH Git forms the
 * installer accepts. It is intentionally only a provenance parser. */
export function parseGitRepositoryIdentity(url: string): GitRepositoryIdentity | null {
  const trimmed = url.trim()
  const scp = /^[^\s@/:]+@([^\s:]+):(.+)$/.exec(trimmed)
  if (scp) {
    return repositoryIdentity(scp[1]!, scp[2]!)
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'ssh:') {
      return null
    }
    return repositoryIdentity(parsed.hostname, parsed.pathname)
  } catch {
    return null
  }
}

function repositoryIdentity(host: string, repositoryPath: string): GitRepositoryIdentity | null {
  const segments = repositoryPath
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean)
  // Why: the scp form is not normalized, so `stablyai/../evil` would read as the official owner.
  if (segments.length < 2 || segments.includes('..')) {
    return null
  }
  const repository = segments.at(-1)!.replace(/\.git$/i, '')
  if (!repository) {
    return null
  }
  const lowerHost = host.toLowerCase()
  const exactPath = [...segments.slice(0, -1), repository].join('/')
  const path = CASE_INSENSITIVE_GIT_HOSTS.has(lowerHost) ? exactPath.toLowerCase() : exactPath
  return { host: lowerHost, owner: segments[0]!, repository, path }
}

/** `host/owner` of a repository, with every GitLab subgroup (`gitlab.com/acme/tools`). */
export function gitRepositoryOwnerLabel(url: string): string | null {
  const identity = parseGitRepositoryIdentity(url)
  return identity
    ? [identity.host, ...identity.path.split('/').slice(0, -1)].join('/').toLowerCase()
    : null
}

/** Same repository regardless of URL spelling (https vs scp, `.git`, case where the host ignores it). */
export function isSameGitRepository(left: string, right: string): boolean {
  const a = parseGitRepositoryIdentity(left)
  const b = parseGitRepositoryIdentity(right)
  if (!a || !b) {
    return left.trim() === right.trim()
  }
  return a.host === b.host && a.path === b.path
}

/** Same plugin location: one repository and one directory in it; a moved directory is a move. */
export function isSamePluginSource(
  left: { url: string; path?: string },
  right: { url: string; path?: string }
): boolean {
  return isSameGitRepository(left.url, right.url) && (left.path ?? '') === (right.path ?? '')
}

/** Display form of a plugin location, naming the directory when it is not the repository root. */
export function pluginSourceLabel(source: { url: string; path?: string }): string {
  return source.path ? `${source.url} (${source.path})` : source.url
}

export function isOfficialOrganizationGitSource(url: string): boolean {
  const source = parseGitRepositoryIdentity(url)
  return source?.host === 'github.com' && source.owner.toLowerCase() === OFFICIAL_PLUGIN_PUBLISHER
}

export function isOfficialMarketplaceGitSource(url: string): boolean {
  const source = parseGitRepositoryIdentity(url)
  return (
    source?.host === 'github.com' &&
    source.owner.toLowerCase() === OFFICIAL_MARKETPLACE_OWNER &&
    source.repository.toLowerCase() === OFFICIAL_MARKETPLACE_REPOSITORY
  )
}
