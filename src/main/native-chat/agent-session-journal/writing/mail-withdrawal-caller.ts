export function isSystemMailWithdrawalCaller(callerKey: string, sessionId: string): boolean {
  return callerKey === `trusted-local:orchestration:session:${sessionId}`
}
