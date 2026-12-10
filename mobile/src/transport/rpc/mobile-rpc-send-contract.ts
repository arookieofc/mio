import type { RpcMethodName as LocalHostMethodName } from '../../../../src/shared/rpc-contract/rpc-params-catalog.generated'
import type { RpcSendParams as LocalHostSendParams } from '../../../../src/shared/rpc-contract/rpc-send-params'

/** These methods can exist on a paired host independently of the bundled server's catalog. */
type PairedHostSendParams = {
  'browser.stop': LocalHostSendParams<'browser.reload'>
  'browser.pagePromptAnswer': { requestId: string; answer: unknown }
  'updater.restartImpact': void
}

export type MobileRpcMethodName = LocalHostMethodName | keyof PairedHostSendParams

export type MobileRpcSendParams<Method extends MobileRpcMethodName> =
  Method extends LocalHostMethodName
    ? LocalHostSendParams<Method>
    : Method extends keyof PairedHostSendParams
      ? PairedHostSendParams[Method]
      : never
