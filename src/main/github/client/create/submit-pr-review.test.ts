import { expect, it, vi } from 'vitest'
import type { GitHubPRReviewDraftComment } from '../../../../shared/github/pull-requests/pull-request-types'
import { ghExecFileAsync } from '../../../git/command-runner/hosted-cli/gh-exec-file'
import { submitPRReview } from './submit-pr-review'

vi.mock('../../../git/command-runner/hosted-cli/gh-exec-file', () => ({
  ghExecFileAsync: vi.fn()
}))

const commitId = '0123456789abcdef0123456789abcdef01234567'
const baseRepository = { owner: 'upstream', repo: 'project', host: 'github.example.test' }
const firstComment: GitHubPRReviewDraftComment = {
  path: 'src/old name.ts',
  line: 14,
  side: 'LEFT',
  startLine: 12,
  body: '    Keep the old "default".\n'
}

function captureReviewRequests() {
  const requests: { args: string[]; host: string | undefined; payload: unknown }[] = []
  vi.mocked(ghExecFileAsync).mockImplementation(async (args, options) => {
    if (args[0] === 'auth' && args[1] === 'status') {
      return { stdout: 'Logged in to github.example.test account reviewer', stderr: '' }
    }
    requests.push({
      args,
      host: options?.host,
      payload: typeof options?.stdin === 'string' ? JSON.parse(options.stdin) : undefined
    })
    return { stdout: '{}', stderr: '' }
  })
  return requests
}

it('submits both anchors and the empty comment summary in one review on the fork base host', async () => {
  const requests = captureReviewRequests()

  const result = await submitPRReview(
    '/fork',
    27,
    'COMMENT',
    ' \n',
    null,
    baseRepository,
    undefined,
    {
      commitId,
      comments: [
        firstComment,
        { path: 'src/new.ts', line: 7, side: 'RIGHT', startLine: 7, body: 'Check the result.' }
      ]
    }
  )

  expect(result).toEqual({ ok: true })
  expect(requests).toEqual([
    {
      args: ['api', '-X', 'POST', 'repos/upstream/project/pulls/27/reviews', '--input', '-'],
      host: 'github.example.test',
      payload: {
        event: 'COMMENT',
        body: '',
        commit_id: commitId,
        comments: [
          {
            path: 'src/old name.ts',
            line: 14,
            side: 'LEFT',
            start_line: 12,
            start_side: 'LEFT',
            body: '    Keep the old "default".\n'
          },
          { path: 'src/new.ts', line: 7, side: 'RIGHT', body: 'Check the result.' }
        ]
      }
    }
  ])
})

it('rejects the entire review when a later inline comment has an invalid anchor', async () => {
  const requests = captureReviewRequests()

  const result = await submitPRReview('/fork', 27, 'COMMENT', '', null, baseRepository, undefined, {
    commitId,
    comments: [firstComment, { ...firstComment, startLine: 15 }]
  })

  expect(result).toMatchObject({ ok: false, errorCode: 'invalidRequest' })
  expect(requests).toEqual([])
})

it('requires a commit SHA before sending inline comments', async () => {
  const requests = captureReviewRequests()

  const result = await submitPRReview('/fork', 27, 'COMMENT', '', null, baseRepository, undefined, {
    comments: [firstComment]
  })

  expect(result).toMatchObject({ ok: false, errorCode: 'invalidRequest' })
  expect(requests).toEqual([])
})
