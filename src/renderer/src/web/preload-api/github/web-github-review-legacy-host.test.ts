import { afterEach, expect, it, vi } from 'vitest'
import { MIN_COMPATIBLE_RUNTIME_SERVER_VERSION } from '../../../../../shared/remote-runtime/protocol/protocol-version'
import type { RuntimeRpcResponse } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import {
  installBrowserGlobals,
  TEST_COMMIT_OID,
  writeStoredRuntimeEnvironment
} from '../../testing/web-preload-api-test-harness'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('../../runtime/client/web-runtime-client')
})

it('blocks drafts and left-side comments that a legacy host would publish incorrectly', async () => {
  const published: string[] = []
  vi.doMock('../../runtime/client/web-runtime-client', () => ({
    WebRuntimeClient: class {
      readonly connectionEpoch = 0

      async call(method: string, params?: { body: string }): Promise<RuntimeRpcResponse<unknown>> {
        const meta = { runtimeId: 'legacy-runtime' }
        if (method === 'status.get') {
          return {
            id: 'status',
            ok: true,
            result: {
              ...meta,
              runtimeProtocolVersion: MIN_COMPATIBLE_RUNTIME_SERVER_VERSION,
              capabilities: ['github.submitPRReview']
            },
            _meta: meta
          }
        }
        if (method === 'github.submitPRReview' && params) {
          published.push(`summary: ${params.body}`)
          return { id: 'submit', ok: true, result: { ok: true }, _meta: meta }
        }
        if (method === 'github.addPRReviewComment' && params) {
          published.push(`RIGHT: ${params.body}`)
          return {
            id: 'comment',
            ok: true,
            result: {
              ok: true,
              comment: {
                id: 1,
                body: params.body,
                author: 'reviewer',
                authorAvatarUrl: '',
                createdAt: '2026-01-01T00:00:00Z',
                url: 'https://example.test/comment/1'
              }
            },
            _meta: meta
          }
        }
        throw new Error(`Unexpected legacy host method ${method}`)
      }

      close(): void {}
    }
  }))
  const globals = installBrowserGlobals()
  writeStoredRuntimeEnvironment(globals.storage, 'legacy-server')
  const [
    { createGitHubApi },
    { callWebRuntimeEnvironment },
    { webRuntimeState },
    { readStoredWebRuntimeEnvironment },
    { addPRReviewCommentForRepo },
    { submitPRReviewForRepo }
  ] = await Promise.all([
    import('./web-github-api'),
    import('../../runtime/client/web-runtime-calls'),
    import('../../runtime/client/web-runtime-session'),
    import('../../pairing/web-runtime-environment'),
    import('@/components/github/github-work-item-comment-mutations'),
    import('@/components/github/github-pull-request-review-submission')
  ])
  webRuntimeState.activeEnvironment = readStoredWebRuntimeEnvironment()
  const gh = createGitHubApi()
  Object.assign(globals.window, {
    api: { gh, runtimeEnvironments: { call: callWebRuntimeEnvironment } }
  })
  const sourceContext: TaskSourceContext = {
    kind: 'task-source',
    provider: 'github',
    projectId: 'project',
    hostId: 'runtime:legacy-server',
    repoId: 'repo'
  }
  const repo = {
    repoPath: '/srv/repo',
    repoId: 'repo',
    prNumber: 12
  }
  const review = {
    ...repo,
    event: 'REQUEST_CHANGES' as const,
    body: 'Please fix the inline issue.'
  }
  const leftComment = { path: 'file.ts', line: 5, side: 'LEFT' as const, body: 'Keep this check.' }
  const draft = {
    ...review,
    commitId: TEST_COMMIT_OID,
    comments: [leftComment]
  }
  const inline = { ...repo, ...leftComment, commitId: TEST_COMMIT_OID }
  const refused = {
    ok: false,
    error: expect.stringMatching(/requires a newer Orca server/)
  }

  await expect(submitPRReviewForRepo({ ...draft, sourceContext })).rejects.toThrow(
    /requires a newer Orca server/
  )
  await expect(gh.submitPRReview(draft)).resolves.toMatchObject(refused)
  await expect(addPRReviewCommentForRepo({ ...inline, sourceContext })).resolves.toMatchObject(
    refused
  )
  await expect(gh.addPRReviewComment(inline)).resolves.toMatchObject(refused)
  expect(published).toEqual([])

  await expect(gh.submitPRReview(review)).resolves.toEqual({ ok: true })
  await expect(gh.addPRReviewComment({ ...inline, side: 'RIGHT' })).resolves.toMatchObject({
    ok: true
  })
  expect(published).toEqual(['summary: Please fix the inline issue.', 'RIGHT: Keep this check.'])
})
