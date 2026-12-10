import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  glabExecFileAsyncMock,
  getGlabKnownHostsMock,
  getProjectRefMock,
  acquireMock,
  releaseMock
} = vi.hoisted(() => ({
  glabExecFileAsyncMock: vi.fn(),
  getGlabKnownHostsMock: vi.fn(),
  getProjectRefMock: vi.fn(),
  acquireMock: vi.fn(),
  releaseMock: vi.fn()
}))

vi.mock('../../git/command-runner/hosted-cli/glab-exec-file', () => ({
  glabExecFileAsync: glabExecFileAsyncMock
}))

vi.mock('../projects/gitlab-known-host-probe', () => ({
  getGlabKnownHosts: getGlabKnownHostsMock
}))

vi.mock('../projects/gitlab-project-ref-resolution', () => ({
  getProjectRef: getProjectRefMock,
  glabHostnameArgs: (
    projectRef: { host: string } | null | undefined,
    connectionId?: string | null
  ) => (connectionId && projectRef?.host ? ['--hostname', projectRef.host] : []),
  glabRepoExecOptions: (repoPath: string, connectionId?: string | null) =>
    connectionId ? {} : { cwd: repoPath }
}))

vi.mock('../requests/glab-request-admission', () => ({
  acquire: acquireMock,
  release: releaseMock,
  withGlabRequestSlot: async <Result, Failure = never>(
    run: () => Promise<Result>,
    onError?: (error: unknown) => Failure
  ): Promise<Result | Failure> => {
    await acquireMock()
    try {
      return await run()
    } catch (error) {
      if (!onError) {
        throw error
      }
      return onError(error)
    } finally {
      releaseMock()
    }
  }
}))

import { listTodos } from './work-item-queries'
import { markAllTodosAsDone, markTodoAsDone } from './gitlab-todo-mutations'

describe('GitLab to-do queries and mutations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getGlabKnownHostsMock.mockResolvedValue(['gitlab.example.com'])
    getProjectRefMock.mockResolvedValue({ host: 'gitlab.example.com', path: 'org/app' })
    acquireMock.mockResolvedValue(undefined)
    releaseMock.mockReturnValue(undefined)
  })

  it('fetches filtered done to-dos with body previews', async () => {
    glabExecFileAsyncMock.mockResolvedValue({
      stdout: JSON.stringify([
        {
          id: 91,
          action_name: 'review_requested',
          target_type: 'MergeRequest',
          target: {
            iid: 12,
            title: 'Add webhook support',
            web_url: 'https://gitlab.example.com/org/app/-/merge_requests/12'
          },
          body: 'Please review the retry handling.',
          project: { path_with_namespace: 'org/app' },
          author: { username: 'alice', avatar_url: '' },
          updated_at: '2026-12-09T06:00:00Z',
          state: 'done'
        }
      ]),
      stderr: ''
    })

    const result = await listTodos(
      '/repo',
      'ssh:prod',
      {},
      {
        state: 'done',
        action: 'review_requested'
      }
    )

    expect(glabExecFileAsyncMock).toHaveBeenCalledWith(
      [
        'api',
        '--hostname',
        'gitlab.example.com',
        'todos?state=done&per_page=50&action=review_requested'
      ],
      {}
    )
    expect(result).toEqual([
      {
        id: 91,
        actionName: 'review_requested',
        targetType: 'MergeRequest',
        targetIid: 12,
        targetTitle: 'Add webhook support',
        targetUrl: 'https://gitlab.example.com/org/app/-/merge_requests/12',
        body: 'Please review the retry handling.',
        projectPath: 'org/app',
        authorUsername: 'alice',
        authorAvatarUrl: '',
        updatedAt: '2026-12-09T06:00:00Z',
        state: 'done'
      }
    ])
  })

  it('rethrows listTodos failures when throwOnError is set', async () => {
    glabExecFileAsyncMock.mockRejectedValue(new Error('HTTP 503 Service Unavailable'))

    await expect(
      listTodos('/repo', null, {}, { state: 'pending', throwOnError: true })
    ).rejects.toThrow('HTTP 503 Service Unavailable')
  })

  it('marks a single to-do as done via POST /todos/:id/mark_as_done', async () => {
    glabExecFileAsyncMock.mockResolvedValue({ stdout: '{}', stderr: '' })

    const result = await markTodoAsDone('/repo', 42, 'ssh:prod')

    expect(result).toEqual({ ok: true })
    expect(glabExecFileAsyncMock).toHaveBeenCalledWith(
      ['api', '--hostname', 'gitlab.example.com', '-X', 'POST', 'todos/42/mark_as_done'],
      { idempotent: false }
    )
    expect(releaseMock).toHaveBeenCalledTimes(1)
  })

  it('classifies permission errors when marking a to-do as done fails', async () => {
    glabExecFileAsyncMock.mockRejectedValue(new Error('HTTP 403 Forbidden'))

    const result = await markTodoAsDone('/repo', 42)

    expect(result).toEqual({
      ok: false,
      errorCode: 'gitlab.issuePermissionDenied',
      error: "You don't have permission to edit this issue. Check your GitLab token scopes."
    })
  })

  it('marks all pending to-dos as done via POST /todos/mark_as_done', async () => {
    glabExecFileAsyncMock.mockResolvedValue({ stdout: '', stderr: '' })

    const result = await markAllTodosAsDone('/repo')

    expect(result).toEqual({ ok: true })
    expect(glabExecFileAsyncMock).toHaveBeenCalledWith(
      ['api', '-X', 'POST', 'todos/mark_as_done'],
      {
        cwd: '/repo',
        idempotent: false
      }
    )
    expect(releaseMock).toHaveBeenCalledTimes(1)
  })
})
