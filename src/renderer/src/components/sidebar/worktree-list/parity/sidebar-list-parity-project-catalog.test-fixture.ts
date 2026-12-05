import type { AppState } from '@/store/types'
import { parseExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { RuntimeRpcResponse } from '../../../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import { buildSidebarProjectCatalog } from '../../../../../../shared/sidebar-list/catalog/sidebar-project-catalog'
import { fetchPairedServerCatalog } from '../../../../../../shared/sidebar-list/catalog/paired-server-catalog'
import { group, repo } from './sidebar-list-golden-factories.test-fixture'
import type { SidebarInputsFeedDomain } from '../../../../../../main/runtime/sidebar-inputs/feed/sidebar-inputs-feed'

const ENVIRONMENT_ID = 'env-1'
const MIO_UPSTREAM = { owner: 'stablyai', repo: 'mio' }

const isServerHost = (hostId: string | null | undefined): boolean =>
  parseExecutionHostId(hostId)?.kind === 'runtime'

// Model unstamped server catalog responses, including an ungrouped copy of the grouped Mio project.
const SERVER_MIO = repo('mio-srv', 'mio', { path: '/srv/mio', upstream: MIO_UPSTREAM })
const SERVER_ANSWERS = {
  'repo.list': { repos: [repo('api', 'api'), SERVER_MIO] },
  'projectGroup.list': {
    groups: [
      group('pg-server-folders', 'Server folders', {
        parentPath: '/srv/folders',
        createdFrom: 'folder-scan',
        tabOrder: 3
      })
    ]
  }
}

// Saved for only some repos, as after a drag that predates the rest: unranked ones keep fetch order.

function answer(method: string): Promise<RuntimeRpcResponse<unknown>> {
  const result =
    method === 'repo.list' || method === 'projectGroup.list' ? SERVER_ANSWERS[method] : null
  return Promise.resolve(
    result
      ? { id: method, ok: true, result, _meta: { runtimeId: 'runtime-a' } }
      : { id: method, ok: false, error: { code: 'method_not_found', message: method } }
  )
}

/** Build main’s catalog from owned rows, server responses and saved manual order. */
export async function projectCatalogFromWindowState(state: AppState) {
  const own = <T extends { executionHostId?: string | null }>(rows: readonly T[]): T[] =>
    rows.filter((row) => !isServerHost(row.executionHostId))
  const server = await fetchPairedServerCatalog(ENVIRONMENT_ID, answer, null)
  if (!server) {
    throw new Error('the server answered no repo.list')
  }
  return buildSidebarProjectCatalog(
    {
      repos: own(state.repos),
      projectGroups: own(state.projectGroups ?? []),
      projects: (state.projects ?? []).filter((project) =>
        project.sourceRepoIds.some((id) => own(state.repos).some((entry) => entry.id === id))
      ),
      setups: (state.projectHostSetups ?? []).filter((setup) => !isServerHost(setup.hostId))
    },
    [server],
    { manualRepoOrder: state.manualRepoOrder, projectOrderBy: state.projectOrderBy }
  )
}

/** Await the server catalog once before serving feed reads. */
export function projectCatalogDomain(state: AppState): SidebarInputsFeedDomain {
  let catalog: Awaited<ReturnType<typeof projectCatalogFromWindowState>> | null = null
  return {
    name: 'projectCatalog',
    read: () => catalog,
    watch: () => () => {},
    ready: async () => {
      catalog ??= await projectCatalogFromWindowState(state)
    }
  }
}
