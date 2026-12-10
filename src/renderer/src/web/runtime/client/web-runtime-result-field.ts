import { callRuntimeResult, type WebRuntimeResultCaller } from './web-runtime-calls'

export async function callRuntimeResultField<Result, Field extends string = string>(
  field: Field,
  ...args: Parameters<WebRuntimeResultCaller>
): Promise<Result> {
  return (await callRuntimeResult<Record<Field, Result>>(...args))[field]
}
