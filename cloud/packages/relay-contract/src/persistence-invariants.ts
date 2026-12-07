import { z } from 'zod'
import { Base64Url32ByteSchema, EpochMsSchema, OpaqueIdSchema, RelayHostIdSchema } from './wire-scalars.js'

export const INVITE_STATE = {
  AVAILABLE: 'available',
  RESERVED: 'reserved',
  COOLDOWN: 'cooldown',
  CONSUMED: 'consumed',
  EXPIRED: 'expired',
  INVALIDATED: 'invalidated'
} as const

export const InviteRecordSchema = z
  .object({
    relayDeviceId: OpaqueIdSchema,
    tokenHash: Base64Url32ByteSchema,
    state: z.nativeEnum(INVITE_STATE),
    attemptCount: z.number().int().nonnegative(),
    maxAttempts: z.number().int().positive(),
    expiresAt: EpochMsSchema,
    reservationId: OpaqueIdSchema.optional(),
    reservationExpiresAt: EpochMsSchema.optional(),
    cooldownUntil: EpochMsSchema.optional()
  })
  .strict()
  .superRefine((invite, context) => {
    if (
      invite.state === INVITE_STATE.RESERVED &&
      (!invite.reservationId || !invite.reservationExpiresAt)
    ) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'reserved invite requires a lease' })
    }
    if (invite.state === INVITE_STATE.COOLDOWN && invite.cooldownUntil === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'cooldown invite requires cooldownUntil'
      })
    }
  })

export type InviteRecord = z.infer<typeof InviteRecordSchema>

function withoutLease(invite: InviteRecord): InviteRecord {
  const { reservationId: _reservationId, reservationExpiresAt: _reservationExpiresAt, ...rest } = invite
  return rest
}

export const TokenFamilySchema = z
  .object({
    currentVersion: z.number().int().positive(),
    currentHash: Base64Url32ByteSchema,
    currentExpiresAt: EpochMsSchema,
    graceVersion: z.number().int().positive().optional(),
    graceHash: Base64Url32ByteSchema.optional(),
    graceExpiresAt: EpochMsSchema.optional(),
    revokedAt: EpochMsSchema.optional()
  })
  .strict()
  .superRefine((family, context) => {
    const graceFields = [family.graceVersion, family.graceHash, family.graceExpiresAt]
    if (graceFields.some((value) => value !== undefined) && graceFields.some((value) => value === undefined)) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'grace fields must be all present or absent' })
    }
    if (family.graceVersion !== undefined && family.graceVersion >= family.currentVersion) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'grace version must precede current' })
    }
  })

export type ResumeCommitDecision =
  | 'renew-current'
  | 'return-unchanged-grace'
  | 'reject-retired'
  | 'reject-expired'
  | 'reject-revoked'

export function decideResumeCommit(
  family: z.infer<typeof TokenFamilySchema>,
  acceptedVersion: number,
  now: number
): ResumeCommitDecision {
  if (family.revokedAt !== undefined && family.revokedAt <= now) return 'reject-revoked'
  if (acceptedVersion === family.currentVersion) {
    return family.currentExpiresAt > now ? 'renew-current' : 'reject-expired'
  }
  if (acceptedVersion === family.graceVersion) {
    return (family.graceExpiresAt ?? 0) > now ? 'return-unchanged-grace' : 'reject-expired'
  }
  return 'reject-retired'
}
