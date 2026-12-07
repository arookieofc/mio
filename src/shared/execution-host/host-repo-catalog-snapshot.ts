import type { Repo } from '../repository/repo-types'

/** The fields a sidebar project row needs; the host stamp is re-applied on read. */
export type HostRepoCatalogSnapshotRepo = Pick<
  Repo,
  'id' | 'path' | 'displayName' | 'badgeColor' | 'addedAt' | 'kind' | 'connectionId'
>

/** A WSL host's last answered `repo.list`, kept on the desktop so a stopped distro still lists its projects. */
export type HostRepoCatalogSnapshot = {
  repos: HostRepoCatalogSnapshotRepo[]
}
