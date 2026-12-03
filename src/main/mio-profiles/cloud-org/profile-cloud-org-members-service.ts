import type {
  MioProfileOrgInviteRevokeArgs,
  MioProfileOrgMemberChangeRoleArgs,
  MioProfileOrgMemberInviteArgs,
  MioProfileOrgMemberMutationResult,
  MioProfileOrgMemberRemoveArgs,
  MioProfileOrgMembersListResult
} from '../../../shared/mio-profiles/mio-profiles'
import type { ActiveMioProfileState } from '../profile-index-store'
import { ensureActiveMioProfile } from '../profile-index-store'
import type { MioCloudAuthConfig } from '../cloud-auth/profile-cloud-auth-config'
import {
  getMioCloudAuthConfig,
  isMioCloudDevAuthEnabled
} from '../cloud-auth/profile-cloud-auth-config'
import type { MioCloudSession } from '../cloud-session/profile-cloud-session-store'
import { MioCloudRequestError } from '../cloud-auth/profile-cloud-client'
import { runWithFreshMioCloudSession } from '../cloud-session/profile-cloud-session-refresh'
import {
  changeMioCloudOrgMemberRole,
  inviteMioCloudOrgMember,
  listMioCloudOrgMembers,
  removeMioCloudOrgMember,
  revokeMioCloudOrgInvite
} from './profile-cloud-org-members-client'
import {
  changeDevMioCloudOrgMemberRole,
  inviteDevMioCloudOrgMember,
  listDevMioCloudOrgMembers,
  removeDevMioCloudOrgMember,
  revokeDevMioCloudOrgInvite
} from './profile-cloud-dev-org-members'

type OrgCallResult<T> =
  | { status: 'ok'; value: T }
  | { status: 'reconnect-required' }
  | { status: 'request-error'; error: MioCloudRequestError }
  | { status: 'failed'; error: string }

// Only 401 should trigger session refresh; return business/permission failures as values.
async function runOrgMemberCall<T>(
  config: MioCloudAuthConfig,
  active: ActiveMioProfileState,
  userDataPath: string,
  call: (session: MioCloudSession) => Promise<T>
): Promise<OrgCallResult<T>> {
  try {
    const operation = await runWithFreshMioCloudSession(
      config,
      active,
      userDataPath,
      async (session) => {
        try {
          return { ok: true as const, value: await call(session) }
        } catch (error) {
          if (error instanceof MioCloudRequestError && error.statusCode !== 401) {
            return { ok: false as const, error }
          }
          throw error
        }
      }
    )
    if (operation.status !== 'ok') {
      return { status: 'reconnect-required' }
    }
    const outcome = operation.value
    return outcome.ok
      ? { status: 'ok', value: outcome.value }
      : { status: 'request-error', error: outcome.error }
  } catch (error) {
    return { status: 'failed', error: error instanceof Error ? error.message : String(error) }
  }
}

function mapMutationRequestError(error: MioCloudRequestError): MioProfileOrgMemberMutationResult {
  switch (error.statusCode) {
    case 403:
      return { status: 'forbidden' }
    case 404:
      return { status: 'not-found' }
    case 409:
      return {
        status: 'conflict',
        reason: error.errorCode === 'already_member' ? 'already_member' : 'already_invited'
      }
    case 400:
      return {
        status: 'invalid',
        reason:
          error.errorCode === 'cannot_remove_self' ? 'cannot_remove_self' : 'cannot_change_own_role'
      }
    default:
      return { status: 'failed', error: error.message }
  }
}

function mapMutationResult(result: OrgCallResult<void>): MioProfileOrgMemberMutationResult {
  switch (result.status) {
    case 'ok':
      return { status: 'ok' }
    case 'reconnect-required':
      return { status: 'reconnect-required' }
    case 'request-error':
      return mapMutationRequestError(result.error)
    case 'failed':
      return { status: 'failed', error: result.error }
  }
}

export async function listMioProfileOrgMembers(
  userDataPath: string,
  orgId: string
): Promise<MioProfileOrgMembersListResult> {
  const active = ensureActiveMioProfile(userDataPath)
  if (isMioCloudDevAuthEnabled()) {
    return { status: 'ok', roster: listDevMioCloudOrgMembers(orgId) }
  }
  const configState = getMioCloudAuthConfig()
  if (!configState.configured) {
    return { status: 'unconfigured' }
  }
  const result = await runOrgMemberCall(configState.config, active, userDataPath, (session) =>
    listMioCloudOrgMembers(configState.config, session, orgId)
  )
  switch (result.status) {
    case 'ok':
      return { status: 'ok', roster: result.value }
    case 'reconnect-required':
      return { status: 'reconnect-required' }
    case 'request-error':
      return { status: 'failed', error: result.error.message }
    case 'failed':
      return { status: 'failed', error: result.error }
  }
}

export async function inviteMioProfileOrgMember(
  userDataPath: string,
  args: MioProfileOrgMemberInviteArgs
): Promise<MioProfileOrgMemberMutationResult> {
  const active = ensureActiveMioProfile(userDataPath)
  if (isMioCloudDevAuthEnabled()) {
    return inviteDevMioCloudOrgMember(args)
  }
  const configState = getMioCloudAuthConfig()
  if (!configState.configured) {
    return { status: 'unconfigured' }
  }
  return mapMutationResult(
    await runOrgMemberCall(configState.config, active, userDataPath, (session) =>
      inviteMioCloudOrgMember(configState.config, session, args)
    )
  )
}

export async function revokeMioProfileOrgInvite(
  userDataPath: string,
  args: MioProfileOrgInviteRevokeArgs
): Promise<MioProfileOrgMemberMutationResult> {
  const active = ensureActiveMioProfile(userDataPath)
  if (isMioCloudDevAuthEnabled()) {
    return revokeDevMioCloudOrgInvite(args)
  }
  const configState = getMioCloudAuthConfig()
  if (!configState.configured) {
    return { status: 'unconfigured' }
  }
  return mapMutationResult(
    await runOrgMemberCall(configState.config, active, userDataPath, (session) =>
      revokeMioCloudOrgInvite(configState.config, session, args)
    )
  )
}

export async function changeMioProfileOrgMemberRole(
  userDataPath: string,
  args: MioProfileOrgMemberChangeRoleArgs
): Promise<MioProfileOrgMemberMutationResult> {
  const active = ensureActiveMioProfile(userDataPath)
  if (isMioCloudDevAuthEnabled()) {
    return changeDevMioCloudOrgMemberRole(args)
  }
  const configState = getMioCloudAuthConfig()
  if (!configState.configured) {
    return { status: 'unconfigured' }
  }
  return mapMutationResult(
    await runOrgMemberCall(configState.config, active, userDataPath, (session) =>
      changeMioCloudOrgMemberRole(configState.config, session, args)
    )
  )
}

export async function removeMioProfileOrgMember(
  userDataPath: string,
  args: MioProfileOrgMemberRemoveArgs
): Promise<MioProfileOrgMemberMutationResult> {
  const active = ensureActiveMioProfile(userDataPath)
  if (isMioCloudDevAuthEnabled()) {
    return removeDevMioCloudOrgMember(args)
  }
  const configState = getMioCloudAuthConfig()
  if (!configState.configured) {
    return { status: 'unconfigured' }
  }
  return mapMutationResult(
    await runOrgMemberCall(configState.config, active, userDataPath, (session) =>
      removeMioCloudOrgMember(configState.config, session, args)
    )
  )
}
