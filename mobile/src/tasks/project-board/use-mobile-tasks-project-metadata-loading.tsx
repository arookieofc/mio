import type { ProjectDetailLoadingModel } from './use-mobile-tasks-project-detail-loading'
import { useEffect } from 'react'
import type { GitHubIssueType } from '../mobile-tasks-view-state-types'
import type { RpcResponse } from '../../transport/rpc/rpc-wire-types'
import type { UnvalidatedRpcRequestPort } from '../../transport/rpc/unvalidated-rpc-request-port'
import { splitRepositorySlug } from '../item-detail/mobile-tasks-item-mapping'
import {
  githubProjectAssignableUserListRead,
  githubProjectIssueTypeListRead,
  githubProjectLabelListRead
} from './mobile-task-project-board-operations'

type ProjectMetadataReply = { ok?: boolean; error?: { message?: string } }

function loadProjectMetadata<Reply extends ProjectMetadataReply, Item>({
  client,
  tasksSupported,
  repository,
  host,
  seedLogins,
  read,
  select,
  setItems,
  setLoading,
  setError,
  failureMessage
}: {
  client: ProjectDetailLoadingModel['client']
  tasksSupported: boolean
  repository: string | null
  host: string
  seedLogins?: string
  read: {
    request: (
      client: UnvalidatedRpcRequestPort,
      params: { owner: string; repo: string; host: string; seedLogins?: string[] },
      options: { timeoutMs: number }
    ) => Promise<RpcResponse>
    interpret: (response: RpcResponse) => Reply
  }
  select: (reply: Reply) => Item[] | undefined
  setItems: (items: Item[]) => void
  setLoading: (loading: boolean) => void
  setError: (error: string) => void
  failureMessage: string
}): (() => void) | undefined {
  const slug = splitRepositorySlug(repository)
  setItems([])
  if (!tasksSupported || !client || !slug) {
    setLoading(false)
    setError('')
    return
  }

  let stale = false
  setError('')
  setLoading(true)
  void read
    .request(
      client,
      { ...slug, host, ...(seedLogins ? { seedLogins: seedLogins.split(',') } : {}) },
      {
        timeoutMs: 30_000
      }
    )
    .then((response) => {
      if (stale) {
        return
      }
      const result = read.interpret(response)
      if (!result.ok) {
        throw new Error(result.error?.message ?? failureMessage)
      }
      setItems(select(result) ?? [])
    })
    .catch((error) => {
      if (!stale) {
        setError(error instanceof Error ? error.message : failureMessage)
      }
    })
    .finally(() => {
      if (!stale) {
        setLoading(false)
      }
    })

  return () => {
    stale = true
  }
}

export function useMobileTasksProjectMetadataLoading(model: ProjectDetailLoadingModel) {
  const {
    activeGitHubProjectHost,
    client,
    projectIssueTypeRepository,
    projectMetadataRepository,
    projectMetadataSeedLogins,
    setProjectAssignableUsers,
    setProjectAssignableUsersError,
    setProjectAssignableUsersLoading,
    setProjectAvailableLabels,
    setProjectIssueTypes,
    setProjectIssueTypesError,
    setProjectIssueTypesLoading,
    setProjectLabelsError,
    setProjectLabelsLoading,
    tasksSupported
  } = model
  useEffect(
    () =>
      loadProjectMetadata({
        client,
        tasksSupported,
        repository: projectMetadataRepository,
        host: activeGitHubProjectHost,
        read: githubProjectLabelListRead,
        select: (reply) => reply.labels,
        setItems: setProjectAvailableLabels,
        setLoading: setProjectLabelsLoading,
        setError: setProjectLabelsError,
        failureMessage: 'Failed to load labels'
      }),
    [activeGitHubProjectHost, client, projectMetadataRepository, tasksSupported]
  )
  useEffect(
    () =>
      loadProjectMetadata({
        client,
        tasksSupported,
        repository: projectMetadataRepository,
        host: activeGitHubProjectHost,
        seedLogins: projectMetadataSeedLogins,
        read: githubProjectAssignableUserListRead,
        select: (reply) => reply.users,
        setItems: setProjectAssignableUsers,
        setLoading: setProjectAssignableUsersLoading,
        setError: setProjectAssignableUsersError,
        failureMessage: 'Failed to load assignees'
      }),
    [
      activeGitHubProjectHost,
      client,
      projectMetadataRepository,
      projectMetadataSeedLogins,
      tasksSupported
    ]
  )
  useEffect(
    () =>
      loadProjectMetadata({
        client,
        tasksSupported,
        repository: projectIssueTypeRepository,
        host: activeGitHubProjectHost,
        read: githubProjectIssueTypeListRead,
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the schema requires the `id` the issue-type write sends and types `name`; `color` and `description` are declared non-nullable by GitHubIssueType but absent from the recorded reply, so requiring them would drop a row main renders.
        select: (reply) => reply.types as GitHubIssueType[] | undefined,
        setItems: setProjectIssueTypes,
        setLoading: setProjectIssueTypesLoading,
        setError: setProjectIssueTypesError,
        failureMessage: 'Failed to load issue types'
      }),
    [activeGitHubProjectHost, client, projectIssueTypeRepository, tasksSupported]
  )
  return model
}

export type ProjectMetadataLoadingModel = ReturnType<typeof useMobileTasksProjectMetadataLoading>
