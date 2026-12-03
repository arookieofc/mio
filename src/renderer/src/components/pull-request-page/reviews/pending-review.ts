import { useMemo, useSyncExternalStore } from 'react'
import { hasBoundedCommentBodyText } from '@/lib/source-control/review/comments/comment-body-submit-state'
import type { GitHubPRReviewDraftComment } from '../../../../../shared/github/pull-requests/pull-request-types'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'

export type PendingPRReviewCommentInput = Readonly<GitHubPRReviewDraftComment>

export type PendingPRReviewComment = PendingPRReviewCommentInput & Readonly<{ id: string }>

export type PendingPRReview = {
  comments: readonly PendingPRReviewComment[]
  addComment: (input: PendingPRReviewCommentInput) => boolean
  removeComment: (id: string) => void
  /** Pass the captured IDs only after that submission succeeds. */
  clearSubmitted: (ids: readonly string[]) => void
}

const STORAGE_PREFIX = 'orca:pending-pr-review:v1:'
const EMPTY_COMMENTS: readonly PendingPRReviewComment[] = []
const commentsByScope = new Map<string, readonly PendingPRReviewComment[]>()
const listeners = new Set<() => void>()

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function normalizeComment({
  path,
  line,
  side,
  startLine,
  body
}: Record<string, unknown>): PendingPRReviewCommentInput | null {
  if (
    typeof path !== 'string' ||
    path.length === 0 ||
    typeof line !== 'number' ||
    !Number.isSafeInteger(line) ||
    line < 1 ||
    (side !== 'LEFT' && side !== 'RIGHT') ||
    (startLine !== undefined &&
      (typeof startLine !== 'number' ||
        !Number.isSafeInteger(startLine) ||
        startLine < 1 ||
        startLine > line)) ||
    typeof body !== 'string' ||
    !hasBoundedCommentBodyText(body)
  ) {
    return null
  }
  return { path, line, side, startLine: startLine === line ? undefined : startLine, body }
}

function loadComments(key: string): readonly PendingPRReviewComment[] {
  try {
    const raw = window.sessionStorage.getItem(key)
    const stored: unknown = raw === null ? null : JSON.parse(raw)
    if (!Array.isArray(stored)) {
      return EMPTY_COMMENTS
    }
    const comments = new Map<string, PendingPRReviewComment>()
    for (const value of stored) {
      if (!isRecord(value)) {
        continue
      }
      const { id } = value
      const input = normalizeComment(value)
      if (input && typeof id === 'string' && id && !comments.has(id)) {
        comments.set(id, { id, ...input })
      }
    }
    return comments.size > 0 ? [...comments.values()] : EMPTY_COMMENTS
  } catch {
    return EMPTY_COMMENTS
  }
}

function readComments(key: string): readonly PendingPRReviewComment[] {
  const cached = commentsByScope.get(key)
  if (cached) {
    return cached
  }
  const comments = loadComments(key)
  if (comments.length > 0) {
    commentsByScope.set(key, comments)
  }
  return comments
}

function writeComments(key: string, comments: readonly PendingPRReviewComment[]): void {
  commentsByScope.set(key, comments)
  try {
    if (comments.length === 0) {
      window.sessionStorage.removeItem(key)
    } else {
      window.sessionStorage.setItem(key, JSON.stringify(comments))
    }
  } catch {
    // Keep the renderer's current drafts if browser session storage is unavailable.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function addPendingComment(key: string, input: PendingPRReviewCommentInput): boolean {
  const comment = normalizeComment(input)
  if (!comment) {
    return false
  }
  const current = readComments(key)
  const duplicate = current.some(
    (existing) =>
      existing.path === comment.path &&
      existing.line === comment.line &&
      existing.side === comment.side &&
      existing.startLine === comment.startLine &&
      existing.body === comment.body
  )
  if (!duplicate) {
    writeComments(key, [...current, { id: createNonSecureContextUuid(), ...comment }])
  }
  return true
}

function removePendingComments(key: string, ids: readonly string[]): void {
  if (ids.length === 0) {
    return
  }
  const current = readComments(key)
  const removed = new Set(ids)
  const next = current.filter(({ id }) => !removed.has(id))
  if (next.length !== current.length) {
    writeComments(key, next)
  }
}

/** Supply the host, account, repository, and PR identity in scopeKey. Drafts require a head SHA. */
export function usePendingPRReview(scopeKey: string, headSha?: string): PendingPRReview {
  const head = headSha?.trim()
  const key = scopeKey && head ? `${STORAGE_PREFIX}${JSON.stringify([scopeKey, head])}` : null
  const { getSnapshot, addComment, removeComment, clearSubmitted } = useMemo(() => {
    const removeComments = (ids: readonly string[]): void => {
      if (key) {
        removePendingComments(key, ids)
      }
    }
    return {
      getSnapshot: () => (key ? readComments(key) : EMPTY_COMMENTS),
      addComment: (input: PendingPRReviewCommentInput) =>
        key !== null && addPendingComment(key, input),
      removeComment: (id: string) => removeComments([id]),
      clearSubmitted: removeComments
    }
  }, [key])
  const comments = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY_COMMENTS)
  return { comments, addComment, removeComment, clearSubmitted }
}
