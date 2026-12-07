import type { PRCheckJob } from '../../../../shared/github/checks/check-types'
export const checkLogRepo = { owner: 'acme', repo: 'widgets' }
export function failedLogJob(id = 77, overrides: Partial<PRCheckJob> = {}): PRCheckJob {
  return {
    id,
    name: `job ${id}`,
    status: 'completed',
    conclusion: 'failure',
    startedAt: 'start',
    completedAt: 'done',
    url: `https://github.com/acme/widgets/actions/jobs/${id}`,
    logTail: null,
    steps: [],
    ...overrides
  }
}
