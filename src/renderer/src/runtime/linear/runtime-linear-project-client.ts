import type { LinearIssue } from '../../../../shared/linear/issue-types'
import type {
  LinearCustomViewModel,
  LinearCustomViewSummary,
  LinearProjectDetail,
  LinearProjectSummary
} from '../../../../shared/linear/project-types'
import type {
  LinearCollectionResult,
  LinearLabel,
  LinearMember,
  LinearTeam,
  LinearWorkflowState,
  LinearWorkspaceSelection
} from '../../../../shared/linear/workspace-types'
import { isRuntimeProviderSearchQueryWithinLimit } from '../issue-search/runtime-provider-search-bounds'
import { callRuntimeRpc } from '../rpc/calls/runtime-rpc-call'
import {
  getLinearRuntimeTarget,
  linearReadForce,
  type LinearCreateProjectResult,
  type LinearReadOptions
} from './runtime-linear-client'
import type { RowLessSource as RuntimeLinearSettings } from '../hosts/selection/default-creation-host'

function runLinearRequest<Result>(
  settings: RuntimeLinearSettings,
  method: string,
  params: unknown,
  localRequest: () => Promise<Result>
): Promise<Result> {
  const target = getLinearRuntimeTarget(settings)
  return target.kind === 'environment'
    ? callRuntimeRpc<Result>(target, method, params, { timeoutMs: 30_000 })
    : localRequest()
}

export async function linearListTeams(
  settings: RuntimeLinearSettings,
  workspaceId?: LinearWorkspaceSelection | null
): Promise<LinearTeam[]> {
  const params = workspaceId ? { workspaceId } : undefined
  return runLinearRequest(settings, 'linear.listTeams', params, () =>
    window.api.linear.listTeams(params)
  )
}

export async function linearListProjects(
  settings: RuntimeLinearSettings,
  query?: string,
  limit?: number,
  workspaceId?: LinearWorkspaceSelection | null,
  options?: LinearReadOptions
): Promise<LinearCollectionResult<LinearProjectSummary>> {
  if (!isRuntimeProviderSearchQueryWithinLimit(query)) {
    return { items: [] }
  }
  const params = {
    query,
    limit,
    workspaceId: workspaceId ?? undefined,
    ...linearReadForce(options)
  }
  return runLinearRequest<LinearCollectionResult<LinearProjectSummary>>(
    settings,
    'linear.listProjects',
    params,
    async () =>
      typeof window.api.linear.listProjects === 'function'
        ? window.api.linear.listProjects(params)
        : { items: [] }
  )
}

export async function linearCreateProject(
  settings: RuntimeLinearSettings,
  args: {
    name: string
    description?: string
    content?: string
    teamIds: string[]
    workspaceId?: string
    leadId?: string | null
    memberIds?: string[]
    labelIds?: string[]
    priority?: number
    startDate?: string
    targetDate?: string
  }
): Promise<LinearCreateProjectResult> {
  return runLinearRequest(settings, 'linear.createProject', args, () =>
    window.api.linear.createProject(args)
  )
}

export async function linearGetProject(
  settings: RuntimeLinearSettings,
  id: string,
  workspaceId: string,
  options?: LinearReadOptions
): Promise<LinearProjectDetail | null> {
  const params = { id, workspaceId, ...linearReadForce(options) }
  return runLinearRequest(settings, 'linear.getProject', params, () =>
    window.api.linear.getProject(params)
  )
}

export async function linearListProjectIssues(
  settings: RuntimeLinearSettings,
  projectId: string,
  limit: number | undefined,
  workspaceId: string,
  options?: LinearReadOptions
): Promise<LinearCollectionResult<LinearIssue>> {
  const params = { projectId, limit, workspaceId, ...linearReadForce(options) }
  return runLinearRequest(settings, 'linear.listProjectIssues', params, () =>
    window.api.linear.listProjectIssues(params)
  )
}

export async function linearListCustomViews(
  settings: RuntimeLinearSettings,
  model: LinearCustomViewModel,
  limit?: number,
  workspaceId?: LinearWorkspaceSelection | null,
  options?: LinearReadOptions
): Promise<LinearCollectionResult<LinearCustomViewSummary>> {
  const params = {
    model,
    limit,
    workspaceId: workspaceId ?? undefined,
    ...linearReadForce(options)
  }
  return runLinearRequest(settings, 'linear.listCustomViews', params, () =>
    window.api.linear.listCustomViews(params)
  )
}

export async function linearGetCustomView(
  settings: RuntimeLinearSettings,
  viewId: string,
  model: LinearCustomViewModel,
  workspaceId: string,
  options?: LinearReadOptions
): Promise<LinearCustomViewSummary | null> {
  const params = { viewId, model, workspaceId, ...linearReadForce(options) }
  return runLinearRequest(settings, 'linear.getCustomView', params, () =>
    window.api.linear.getCustomView(params)
  )
}

export async function linearListCustomViewIssues(
  settings: RuntimeLinearSettings,
  viewId: string,
  limit: number | undefined,
  workspaceId: string,
  options?: LinearReadOptions
): Promise<LinearCollectionResult<LinearIssue>> {
  const params = { viewId, limit, workspaceId, ...linearReadForce(options) }
  return runLinearRequest(settings, 'linear.listCustomViewIssues', params, () =>
    window.api.linear.listCustomViewIssues(params)
  )
}

export async function linearListCustomViewProjects(
  settings: RuntimeLinearSettings,
  viewId: string,
  limit: number | undefined,
  workspaceId: string,
  options?: LinearReadOptions
): Promise<LinearCollectionResult<LinearProjectSummary>> {
  const params = { viewId, limit, workspaceId, ...linearReadForce(options) }
  return runLinearRequest(settings, 'linear.listCustomViewProjects', params, () =>
    window.api.linear.listCustomViewProjects(params)
  )
}

export async function linearTeamStates(
  settings: RuntimeLinearSettings,
  teamId: string,
  workspaceId?: string | null
): Promise<LinearWorkflowState[]> {
  const params = { teamId, workspaceId: workspaceId ?? undefined }
  return runLinearRequest(settings, 'linear.teamStates', params, () =>
    window.api.linear.teamStates(params)
  )
}

export async function linearTeamLabels(
  settings: RuntimeLinearSettings,
  teamId: string,
  workspaceId?: string | null
): Promise<LinearLabel[]> {
  const params = { teamId, workspaceId: workspaceId ?? undefined }
  return runLinearRequest(settings, 'linear.teamLabels', params, () =>
    window.api.linear.teamLabels(params)
  )
}

export async function linearTeamMembers(
  settings: RuntimeLinearSettings,
  teamId: string,
  workspaceId?: string | null
): Promise<LinearMember[]> {
  const params = { teamId, workspaceId: workspaceId ?? undefined }
  return runLinearRequest(settings, 'linear.teamMembers', params, () =>
    window.api.linear.teamMembers(params)
  )
}
