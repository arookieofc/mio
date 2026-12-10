import { randomUUID } from 'node:crypto'
import {
  LINEAR_WRITE_BODY_CAP,
  type LinearCreateRequest
} from '../../../../shared/linear/agent-access'
import { createIssueForAgent as createLinearIssueForAgent } from '../../../linear/issues/linear-issue-mutations'
import { LinearWriteFailure } from '../../../linear/issues/linear-issue-write-support'
import { linearError } from '../../../linear/issues/context/linear-access-errors'
import type { LinearCreateResult } from '../../../../shared/linear/agent-result-types'
import { RuntimeLinearSaveFieldCommands } from './runtime-linear-save-fields-commands'
import { createOrRecoverLinearWrite } from './runtime-linear-write-action'

export class RuntimeLinearCreateCommands extends RuntimeLinearSaveFieldCommands {
  async linearIssueCreate(
    params: LinearCreateRequest,
    cancellation?: AbortSignal
  ): Promise<LinearCreateResult> {
    if ((params.body?.length ?? 0) > LINEAR_WRITE_BODY_CAP) {
      throw linearError('linear_body_too_large', 'Linear issue body is too large.')
    }
    const writeId = params.writeId ?? randomUUID()
    const {
      owner: { team, parent },
      result
    } = await this.runLinearAgentAction(
      async (signal) => {
        const parent =
          params.parentInput || params.parentCurrent
            ? await this.resolveLinearAgentWriteTarget(
                {
                  input: params.parentInput,
                  current: params.parentCurrent,
                  workspaceId: params.workspaceId,
                  context: params.context
                },
                signal
              )
            : null
        if (parent && params.workspaceId && params.workspaceId !== parent.workspaceId) {
          throw linearError(
            'linear_invalid_workspace',
            'The parent issue belongs to a different workspace.'
          )
        }
        const team = await this.resolveLinearCreateTeam(
          params.teamInput ?? params.teamKey,
          params.workspaceId,
          parent,
          signal
        )
        const createFields = await this.resolveLinearCreateFields(params, team, signal)
        const parentId = parent?.issue.id ?? null
        const existing =
          params.writeId !== undefined
            ? await this.getMatchingLinearCreatedIssue(
                writeId,
                team.id,
                parentId,
                team.workspaceId,
                true,
                createFields,
                signal
              )
            : null
        return { team, parent, parentId, createFields, existing }
      },
      ({ team, parent, parentId, createFields, existing }, options) =>
        createOrRecoverLinearWrite(
          existing,
          () =>
            createLinearIssueForAgent(team.id, params.title, params.body, team.workspaceId, {
              id: writeId,
              parentId,
              ...createFields,
              ...options
            }),
          () =>
            this.refetchLinearIssueAfterDuplicate(
              writeId,
              team.id,
              parentId,
              team.workspaceId,
              createFields,
              () =>
                this.linearCreateStyleUnconfirmed('create', writeId, null, {
                  team,
                  parent,
                  title: params.title,
                  bodyRequired: params.body !== undefined,
                  createFields
                }),
              options.signal
            ),
          (issue) => {
            if (!this.linearCreatedIssueMatchesIntent(issue, createFields)) {
              throw new LinearWriteFailure(
                'unconfirmed',
                'Linear issue create could not be confirmed with the requested task fields.'
              )
            }
          }
        ),
      ({ team, parent, createFields }, cause) =>
        this.linearCreateStyleUnconfirmed('create', writeId, null, {
          team,
          parent,
          title: params.title,
          bodyRequired: params.body !== undefined,
          createFields,
          cause
        }),
      cancellation
    )
    if (parent) {
      this.notifyLinearLinkedIssueUpdated(parent.workspaceId, parent.issue.identifier)
    }
    return this.linearCreateResult(result.record, team.workspaceId, writeId, result.deduplicated)
  }
}
