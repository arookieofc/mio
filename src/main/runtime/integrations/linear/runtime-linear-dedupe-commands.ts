import {
  getAttachmentByUuidForAgent as getLinearAttachmentByUuidForAgent,
  getCommentByUuidForAgent as getLinearCommentByUuidForAgent,
  getIssueByUuidForAgent as getLinearIssueByUuidForAgent
} from '../../../linear/issues/linear-issue-lookups'
import { sameStringSet } from './linear-label-id-equality'
import {
  LinearAgentAccessError,
  linearError,
  sanitizeLinearErrorMessage
} from '../../../linear/issues/context/linear-access-errors'
import type { LinearCreateFieldIntent } from './linear-create-field-intent'
import { RuntimeLinearCommentLookupCommands } from './runtime-linear-comment-lookup-commands'

export class RuntimeLinearDedupeCommands extends RuntimeLinearCommentLookupCommands {
  public getMatchingLinearCommentWrite(
    writeId: string,
    issueId: string,
    parentId: string | null,
    workspaceId: string,
    required: boolean,
    signal?: AbortSignal
  ): Promise<Awaited<ReturnType<typeof getLinearCommentByUuidForAgent>> | null> {
    return this.readMatchingLinearWrite(
      () => getLinearCommentByUuidForAgent(writeId, workspaceId, signal),
      (comment) => comment.issue.id === issueId && comment.parentId === parentId,
      'The write id belongs to a different comment target.',
      required,
      signal
    )
  }

  public getMatchingLinearAttachmentWrite(
    writeId: string,
    issueId: string,
    workspaceId: string,
    required: boolean,
    signal?: AbortSignal
  ): Promise<Awaited<ReturnType<typeof getLinearAttachmentByUuidForAgent>> | null> {
    return this.readMatchingLinearWrite(
      () => getLinearAttachmentByUuidForAgent(writeId, workspaceId, signal),
      (attachment) => attachment.issue.id === issueId,
      'The write id belongs to a different attachment target.',
      required,
      signal
    )
  }

  public getMatchingLinearCreatedIssue(
    writeId: string,
    teamId: string,
    parentId: string | null,
    workspaceId: string,
    required: boolean,
    intent: LinearCreateFieldIntent = {},
    signal?: AbortSignal
  ): Promise<Awaited<ReturnType<typeof getLinearIssueByUuidForAgent>> | null> {
    return this.readMatchingLinearWrite(
      () => getLinearIssueByUuidForAgent(writeId, workspaceId, signal),
      (issue) =>
        issue.team.id === teamId &&
        (issue.parent?.id ?? null) === parentId &&
        this.linearCreatedIssueMatchesIntent(issue, intent),
      'The write id belongs to a different issue target.',
      required,
      signal
    )
  }

  private async readMatchingLinearWrite<T>(
    lookup: () => Promise<T | null>,
    matches: (record: T) => boolean,
    mismatch: string,
    required: boolean,
    signal?: AbortSignal
  ): Promise<T | null> {
    signal?.throwIfAborted()
    const record = await this.readLinearWriteLookup(lookup)
    if (!record) {
      return null
    }
    if (matches(record)) {
      return record
    }
    if (required) {
      throw linearError('linear_invalid_write_id', mismatch)
    }
    return null
  }

  public refetchLinearCommentAfterDuplicate(
    writeId: string,
    issueId: string,
    parentId: string | null,
    workspaceId: string,
    unconfirmed: (cause?: string) => LinearAgentAccessError,
    signal?: AbortSignal
  ): Promise<NonNullable<Awaited<ReturnType<typeof getLinearCommentByUuidForAgent>>>> {
    return this.resolveDuplicateLinearWrite(
      () =>
        this.getMatchingLinearCommentWrite(writeId, issueId, parentId, workspaceId, true, signal),
      unconfirmed,
      signal
    )
  }

  public refetchLinearAttachmentAfterDuplicate(
    writeId: string,
    issueId: string,
    workspaceId: string,
    unconfirmed: (cause?: string) => LinearAgentAccessError,
    signal?: AbortSignal
  ): Promise<NonNullable<Awaited<ReturnType<typeof getLinearAttachmentByUuidForAgent>>>> {
    return this.resolveDuplicateLinearWrite(
      () => this.getMatchingLinearAttachmentWrite(writeId, issueId, workspaceId, true, signal),
      unconfirmed,
      signal
    )
  }

  public refetchLinearIssueAfterDuplicate(
    writeId: string,
    teamId: string,
    parentId: string | null,
    workspaceId: string,
    intent: LinearCreateFieldIntent,
    unconfirmed: (cause?: string) => LinearAgentAccessError,
    signal?: AbortSignal
  ): Promise<NonNullable<Awaited<ReturnType<typeof getLinearIssueByUuidForAgent>>>> {
    return this.resolveDuplicateLinearWrite(
      () =>
        this.getMatchingLinearCreatedIssue(
          writeId,
          teamId,
          parentId,
          workspaceId,
          true,
          intent,
          signal
        ),
      unconfirmed,
      signal
    )
  }

  private async resolveDuplicateLinearWrite<T>(
    lookup: () => Promise<T | null>,
    unconfirmed: (cause?: string) => LinearAgentAccessError,
    signal?: AbortSignal
  ): Promise<T> {
    signal?.throwIfAborted()
    try {
      // A duplicate id proves a prior write only when the saved target and intent match.
      const record = await lookup()
      if (record) {
        return record
      }
    } catch (error) {
      if (error instanceof LinearAgentAccessError && error.code === 'linear_invalid_write_id') {
        throw error
      }
      throw unconfirmed(
        sanitizeLinearErrorMessage(error instanceof Error ? error.message : String(error))
      )
    }
    throw unconfirmed()
  }

  public async readLinearWriteLookup<T>(lookup: () => Promise<T>): Promise<T> {
    try {
      return await lookup()
    } catch (error) {
      throw this.mapLinearReadFailure(error)
    }
  }
  public linearCreatedIssueMatchesIntent(
    issue: NonNullable<Awaited<ReturnType<typeof getLinearIssueByUuidForAgent>>>,
    intent: LinearCreateFieldIntent
  ): boolean {
    if (intent.stateId !== undefined && issue.state?.id !== intent.stateId) {
      return false
    }
    if (intent.assigneeId !== undefined && (issue.assignee?.id ?? null) !== intent.assigneeId) {
      return false
    }
    if (intent.priority !== undefined && issue.priority !== intent.priority) {
      return false
    }
    if (intent.estimate !== undefined && (issue.estimate ?? null) !== intent.estimate) {
      return false
    }
    if (intent.dueDate !== undefined && (issue.dueDate ?? null) !== intent.dueDate) {
      return false
    }
    if (intent.projectId !== undefined && (issue.project?.id ?? null) !== intent.projectId) {
      return false
    }
    const issueLabelIds = issue.labelIds ?? issue.labels?.map((label) => label.id) ?? []
    if (intent.labelIds !== undefined && !sameStringSet(issueLabelIds, intent.labelIds)) {
      return false
    }
    return true
  }
}
