import type { LinearProjectSummary } from '../../../shared/linear/project-types'
import type { LinearConcreteWorkspaceId } from '../../../shared/linear/workspace-types'
import { PROJECT_TEAMS_QUERY } from './linear-project-graphql'
import type {
  LinearRawVariables,
  ProjectTeamsResponse
} from '../collections/linear-collection-nodes'
import { normalizeConcreteWorkspaceId } from '../collections/linear-collection-models'
import { linearConnectionHasNextPage } from '../issues/context/linear-connection-pages'
import { readProjectInWorkspace } from './linear-project-queries'

export async function listProjectTeams(
  projectId: string,
  workspaceId: LinearConcreteWorkspaceId,
  force = false,
  signal?: AbortSignal
): Promise<NonNullable<LinearProjectSummary['teams']>> {
  const id = projectId.trim()
  if (!id) {
    throw new Error('Project ID is required')
  }
  const concreteWorkspaceId = normalizeConcreteWorkspaceId(workspaceId)
  const key = `listProjectTeams:${concreteWorkspaceId}:${id}`
  return readProjectInWorkspace(
    key,
    concreteWorkspaceId,
    [],
    async (entry) => {
      const teams: NonNullable<LinearProjectSummary['teams']> = []
      let after: string | undefined
      while (true) {
        signal?.throwIfAborted()
        const result = await entry.client.client.rawRequest<
          ProjectTeamsResponse,
          LinearRawVariables
        >(PROJECT_TEAMS_QUERY, {
          id,
          first: 50,
          ...(after ? { after } : {})
        })
        const project = result.data?.project
        if (!project) {
          throw new Error('Project was not found')
        }
        const connection = project.teams
        const nodes = connection?.nodes ?? []
        teams.push(
          ...nodes.map((team) => ({
            id: team.id,
            name: team.name ?? '',
            key: team.key ?? undefined
          }))
        )
        const nextCursor = connection?.pageInfo?.endCursor ?? undefined
        if (
          !linearConnectionHasNextPage(connection) ||
          !nextCursor ||
          nextCursor === after ||
          nodes.length === 0
        ) {
          break
        }
        after = nextCursor
      }
      return teams
    },
    force,
    signal
  )
}
