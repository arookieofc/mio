import { defineMethod, defineStreamingMethod, type RpcContext } from '../core'
import { rpcCallerOperationKey } from '../callers/rpc-caller-identity'
import type { MioServerSignIn } from '../../../mio-profiles/mio-server-sign-in'
import { resolveMioServerSignIn } from '../../../mio-profiles/mio-server-sign-in-slot'
import {
  MioAccountSelectOrgParams,
  MioAccountSignInCompleteParams,
  MioAccountSignInFlowParams,
  MioAccountSignInStartParams,
  MioAccountSignInWaitParams,
  MioAccountUnsubscribeParams
} from '../../../../shared/rpc-contract/mio-account-params'

// Per-process counter: same-millisecond subscriptions must not evict each other's cleanup.
let subscriptionSeq = 0

async function server(): Promise<MioServerSignIn> {
  const installed = await resolveMioServerSignIn()
  if (!installed) {
    throw new Error('Signing in to Mio is not available on this host. Update Mio on it.')
  }
  return installed
}

function flowOwner({ caller }: Pick<RpcContext, 'caller'>): string {
  if (!caller) {
    throw new Error('This client cannot sign this host in.')
  }
  return rpcCallerOperationKey(caller)
}

// `workspace`: anyone who can run commands here could run the sign-in in a terminal anyway.
export const MIO_ACCOUNT_METHODS = [
  defineMethod({
    name: 'mioAccount.status',
    permission: 'workspace',
    params: null,
    handler: async () => (await server()).status()
  }),
  defineMethod({
    name: 'mioAccount.signIn.start',
    permission: 'workspace',
    params: MioAccountSignInStartParams,
    handler: async ({ switchAccount, approveInBrowser }, ctx) =>
      (await server()).startSignIn(flowOwner(ctx), switchAccount ? 'switch-account' : 'sign-in', {
        approveInBrowser
      })
  }),
  defineMethod({
    name: 'mioAccount.signIn.wait',
    permission: 'workspace',
    params: MioAccountSignInWaitParams,
    handler: async ({ flowId, afterRevision }, ctx) =>
      (await server()).waitSignIn(flowOwner(ctx), flowId, afterRevision, ctx.signal)
  }),
  defineMethod({
    name: 'mioAccount.signIn.complete',
    permission: 'workspace',
    params: MioAccountSignInCompleteParams,
    handler: async ({ flowId, code, state, redirectUri }, ctx) =>
      (await server()).completeSignIn(flowOwner(ctx), flowId, { code, state, redirectUri })
  }),
  defineMethod({
    name: 'mioAccount.signIn.cancel',
    permission: 'workspace',
    params: MioAccountSignInFlowParams,
    handler: async ({ flowId }, ctx) => (await server()).cancelSignIn(flowOwner(ctx), flowId)
  }),
  defineMethod({
    name: 'mioAccount.selectOrg',
    permission: 'workspace',
    params: MioAccountSelectOrgParams,
    handler: async ({ orgId }) => (await server()).selectOrg(orgId)
  }),
  defineMethod({
    name: 'mioAccount.signOut',
    permission: 'workspace',
    params: null,
    handler: async () => (await server()).signOut()
  }),
  defineStreamingMethod({
    name: 'mioAccount.subscribe',
    permission: 'workspace',
    params: null,
    handler: async (_params, { runtime, connectionId }, emit) => {
      const account = await server()
      await new Promise<void>((resolve) => {
        const unsubscribe = account.onChanged((status) => emit({ type: 'status', status }))
        const subscriptionId = `mio-account-${connectionId ?? 'inproc'}-${++subscriptionSeq}`
        runtime.registerSubscriptionCleanup(
          subscriptionId,
          () => {
            unsubscribe()
            emit({ type: 'end' })
            resolve()
          },
          connectionId
        )
        emit({ type: 'ready', subscriptionId, status: account.status() })
      })
    }
  }),
  defineMethod({
    name: 'mioAccount.unsubscribe',
    permission: 'workspace',
    params: MioAccountUnsubscribeParams,
    handler: async ({ subscriptionId }, { runtime }) => {
      runtime.cleanupSubscription(subscriptionId)
      return { unsubscribed: true }
    }
  })
]
