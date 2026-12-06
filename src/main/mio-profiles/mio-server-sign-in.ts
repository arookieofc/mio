import { startRepeatingTimer, type RepeatingTimerHandle } from '../lib/repeating-timer'
import {
  isMioAccountApprovalPrompt,
  type MioAccountServerStatus,
  type MioAccountSignInIntent,
  type MioAccountSignInPrompt,
  type MioAccountSignInStatus
} from '../../shared/mio-account-server-sign-in'
import { CallerOwnedSignInFlows } from '../runtime/caller-owned-sign-in-flows'
import { readMioAccountStorage, toServerStatus } from './mio-account-server-status'
import { onMioCloudSessionInvalidated } from './cloud-session/profile-cloud-session-invalidation'
import {
  intentOf,
  runServerSignIn,
  type MioServerSignInDeps,
  type SignInCode,
  type SignInProvider,
  type SignInResult
} from './mio-server-sign-in-run'

export type { MioServerSignInDeps } from './mio-server-sign-in-run'

const DAILY_REFRESH_MS = 24 * 60 * 60 * 1000
const MAX_ERROR_CHARS = 600

/** Lets a client that can run commands on this host sign its Mio account in or out.
 * The host makes and keeps the PKCE verifier; the client only relays the one-time code. */
export class MioServerSignIn {
  private readonly flows: CallerOwnedSignInFlows<
    SignInProvider,
    MioAccountSignInPrompt,
    SignInCode,
    SignInResult
  >
  private readonly listeners = new Set<(status: MioAccountServerStatus) => void>()
  private readonly stopInvalidation: () => void
  private dailyRefresh: RepeatingTimerHandle | null = null

  constructor(private readonly deps: MioServerSignInDeps) {
    this.flows = new CallerOwnedSignInFlows(
      (provider, channel) => runServerSignIn(this.deps, provider, channel, () => this.publish()),
      {
        acceptsPrompt: () => true,
        // An approve-in-browser flow finishes from Mio Cloud; nothing is pasted into it.
        acceptsCode: (prompt) => prompt !== undefined && !isMioAccountApprovalPrompt(prompt),
        describeFailure: (message) => ({
          error:
            message.length > MAX_ERROR_CHARS ? `${message.slice(0, MAX_ERROR_CHARS)}…` : message
        }),
        busyMessage: 'Another device is signing this server in. Finish or cancel it there first.',
        // Newest wins: a browser page another device left open never blocks signing in from here.
        supersedes: (running, next) =>
          running.provider.endsWith(':approve') &&
          running.phase === 'waiting' &&
          next.endsWith(':approve')
      }
    )
    const stopInvalidation = onMioCloudSessionInvalidated(() => this.publish())
    // The desktop window signs out through the account service directly, not through signOut() here.
    const stopSignOutWatch = deps.account.onSignOutStarted?.(() => this.cancelActive())
    this.stopInvalidation = () => {
      stopInvalidation()
      stopSignOutWatch?.()
    }
  }

  status(): MioAccountServerStatus {
    return toServerStatus(this.deps.account.getAuthStatus(), readMioAccountStorage())
  }

  onChanged(listener: (status: MioAccountServerStatus) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  startSignIn(
    owner: string,
    intent: MioAccountSignInIntent,
    options: { approveInBrowser?: boolean } = {}
  ): MioAccountSignInStatus {
    return toWire(this.flows.start(owner, options.approveInBrowser ? `${intent}:approve` : intent))
  }

  async waitSignIn(
    owner: string,
    flowId: string,
    afterRevision: number,
    signal?: AbortSignal
  ): Promise<MioAccountSignInStatus> {
    return toWire(await this.flows.wait(owner, flowId, afterRevision, signal))
  }

  completeSignIn(owner: string, flowId: string, code: SignInCode): MioAccountSignInStatus {
    return toWire(this.flows.submitCode(owner, flowId, code))
  }

  async cancelSignIn(owner: string, flowId: string): Promise<MioAccountSignInStatus> {
    return toWire(await this.flows.cancel(owner, flowId))
  }

  async selectOrg(orgId: string): Promise<MioAccountServerStatus> {
    const result = await this.deps.account.selectOrg(orgId)
    if (result.status === 'failed') {
      throw new Error(result.error)
    }
    if (result.status !== 'selected') {
      throw new Error('Sign this server in again to change its organization.')
    }
    return this.publish()
  }

  private cancelActive(): void {
    const pending = this.flows.activeFlow()
    if (pending) {
      void this.flows.cancel(pending.owner, pending.flowId)
    }
  }

  async signOut(): Promise<MioAccountServerStatus> {
    // A sign-in still waiting for its code must not land after the sign-out.
    const pending = this.flows.activeFlow()
    if (pending) {
      await this.flows.cancel(pending.owner, pending.flowId)
    }
    await this.deps.account.signOut()
    console.info('[mio-account] Signed out')
    return this.publish()
  }

  /** Keeps an idle server's 30-day sliding session alive; a busy one refreshes on demand anyway. */
  startDailyRefresh(): void {
    if (this.dailyRefresh) {
      return
    }
    this.dailyRefresh = startRepeatingTimer(() => this.refreshIfSignedIn(), DAILY_REFRESH_MS, {
      unref: true
    })
  }

  async refreshIfSignedIn(): Promise<void> {
    if (this.deps.account.getAuthStatus().state !== 'connected') {
      return
    }
    const result = await this.deps.account.refreshAuth().catch(() => null)
    if (result?.status === 'reconnect-required') {
      console.info('[mio-account] Session expired; sign in again')
      this.publish()
    }
  }

  dispose(): void {
    if (this.dailyRefresh) {
      this.dailyRefresh.stop()
      this.dailyRefresh = null
    }
    this.stopInvalidation()
    this.listeners.clear()
  }

  private publish(): MioAccountServerStatus {
    const status = this.status()
    for (const listener of this.listeners) {
      listener(status)
    }
    return status
  }
}

function toWire(
  status: Omit<MioAccountSignInStatus, 'provider'> & { provider: SignInProvider }
): MioAccountSignInStatus {
  return { ...status, provider: intentOf(status.provider) }
}

export {
  getMioServerSignIn,
  installMioServerSignIn,
  mioAccountRuntimeCapabilities,
  resolveMioServerSignIn
} from './mio-server-sign-in-slot'
