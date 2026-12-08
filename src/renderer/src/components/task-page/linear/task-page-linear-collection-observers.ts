import type { LinearIssue } from '../../../../../shared/linear/issue-types'
import type { LinearCollectionResult } from '../../../../../shared/linear/workspace-types'
import type { useLinearIssueResult } from '@/lib/work-items/linear/linear-issue-committed-state'
import { linearIssueReadError } from '@/lib/work-items/linear/linear-read-error'
import { taskProviderErrorText } from '@/lib/work-items/task-provider-error-copy'
import {
  observeLinearIssueRead,
  type LinearIssueRead
} from '@/store/slices/linear/linear-issue-read-lifecycle'

type IssueCollection = LinearCollectionResult<LinearIssue>
type IssueCollectionResult = Pick<
  ReturnType<typeof useLinearIssueResult<IssueCollection>>,
  'read' | 'setLoading'
>

function taskPageLinearReadError(error: unknown): string {
  return taskProviderErrorText(linearIssueReadError(error))
}

export function observeTaskPageLinearMetadata<T>(
  request: Promise<T>,
  setResult: (result: T) => void,
  setLoading: (loading: boolean) => void,
  setError: (error: string) => void,
  onPublished?: (result: T) => void
): () => void {
  let cancelled = false
  void request
    .then((result) => {
      if (!cancelled) {
        setResult(result)
        setLoading(false)
        onPublished?.(result)
      }
    })
    .catch((error) => {
      if (!cancelled) {
        setError(taskPageLinearReadError(error))
        setLoading(false)
      }
    })
  return () => {
    cancelled = true
  }
}

export function observeTaskPageLinearIssueCollection(
  request: LinearIssueRead<IssueCollection>,
  { read, setLoading }: IssueCollectionResult
): () => void {
  let cancelled = false
  const release = observeLinearIssueRead(
    request,
    () => !cancelled,
    (lease, view) => {
      if (view.kind === 'abandoned') {
        if (!cancelled) {
          setLoading(false)
        }
        return
      }
      read(lease, view, {
        ...(view.data ? { data: view.data } : {}),
        error:
          view.kind === 'error'
            ? taskPageLinearReadError(view.error)
            : view.data?.errors?.length
              ? taskPageLinearReadError(view.data.errors[0].message)
              : null,
        loading: view.kind === 'loading'
      })
    }
  )
  return () => {
    cancelled = true
    release()
  }
}
