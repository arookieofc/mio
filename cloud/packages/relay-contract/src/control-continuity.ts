

export const CONTROL_CONTINUITY_LIMITS = {
  orphanGraceMs: 30 * 1000,
  authRefreshMinBeforeExpiryMs: 60 * 1000,
  authRefreshMaxBeforeExpiryMs: 120 * 1000,
  expiredAuthExistingSpliceGraceMs: 60 * 1000
} as const

export function controlLossDisposition(input: {
  matchingResumeSecret: boolean
  competingGeneration: boolean
}): 'rebind' | 'fence-old' | 'orphan-grace' {
  if (input.matchingResumeSecret) return 'rebind'
  if (input.competingGeneration) return 'fence-old'
  return 'orphan-grace'
}

export interface RelayAuthIdentity {
  sub: string
  prof: string
  org?: string
  relayHostId: string
}
