import type {
  MioCloudSignInProgress,
  ConnectCurrentMioProfileResult,
  CreateCloudLinkedMioProfileArgs,
  CreateCloudLinkedMioProfileResult,
  CreateLocalMioProfileArgs,
  CreateLocalMioProfileResult,
  FindMioProfileProjectsByPathArgs,
  FindMioProfileProjectsByPathResult,
  MioProfileAuthStatus,
  MioProfileListResult,
  MioProfileOrgInviteRevokeArgs,
  MioProfileOrgMemberChangeRoleArgs,
  MioProfileOrgMemberInviteArgs,
  MioProfileOrgMemberMutationResult,
  MioProfileOrgMemberRemoveArgs,
  MioProfileOrgMembersListArgs,
  MioProfileOrgMembersListResult,
  RefreshCurrentMioProfileAuthResult,
  SelectMioProfileOrgArgs,
  SelectMioProfileOrgResult,
  SignOutCurrentMioProfileResult,
  SwitchMioProfileArgs,
  SwitchMioProfileResult,
  TransferMioProfileProjectArgs,
  TransferMioProfileProjectResult
} from '../../../mio-profiles/mio-profiles'
import type { MioCloudConsoleOpenArgs, MioCloudConsoleOpenResult } from '../../../mio-cloud-console'

export type MioProfileApi = {
  list: () => Promise<MioProfileListResult>
  authStatus: () => Promise<MioProfileAuthStatus>
  /** Fires when main changed the stored auth status on its own (e.g. a revoked session). */
  onAuthStatusChanged: (callback: () => void) => () => void
  createLocal: (args?: CreateLocalMioProfileArgs) => Promise<CreateLocalMioProfileResult>
  createCloudLinked: (
    args?: CreateCloudLinkedMioProfileArgs
  ) => Promise<CreateCloudLinkedMioProfileResult>
  switchProfile: (args: SwitchMioProfileArgs) => Promise<SwitchMioProfileResult>
  transferProject: (args: TransferMioProfileProjectArgs) => Promise<TransferMioProfileProjectResult>
  findProjectProfiles: (
    args: FindMioProfileProjectsByPathArgs
  ) => Promise<FindMioProfileProjectsByPathResult>
  connectCurrent: () => Promise<ConnectCurrentMioProfileResult>
  signInProgress: () => Promise<MioCloudSignInProgress | null>
  onSignInProgressChanged: (
    callback: (progress: MioCloudSignInProgress | null) => void
  ) => () => void
  cancelSignIn: () => Promise<void>
  refreshAuth: () => Promise<RefreshCurrentMioProfileAuthResult>
  signOutCurrent: () => Promise<SignOutCurrentMioProfileResult>
  selectOrg: (args: SelectMioProfileOrgArgs) => Promise<SelectMioProfileOrgResult>
  orgMembersList: (args: MioProfileOrgMembersListArgs) => Promise<MioProfileOrgMembersListResult>
  orgMemberInvite: (
    args: MioProfileOrgMemberInviteArgs
  ) => Promise<MioProfileOrgMemberMutationResult>
  orgInviteRevoke: (
    args: MioProfileOrgInviteRevokeArgs
  ) => Promise<MioProfileOrgMemberMutationResult>
  orgMemberChangeRole: (
    args: MioProfileOrgMemberChangeRoleArgs
  ) => Promise<MioProfileOrgMemberMutationResult>
  orgMemberRemove: (
    args: MioProfileOrgMemberRemoveArgs
  ) => Promise<MioProfileOrgMemberMutationResult>
  /** Opens a web console page in the system browser, signed in when auth issues a ticket. */
  openCloudConsole: (args: MioCloudConsoleOpenArgs) => Promise<MioCloudConsoleOpenResult>
}
