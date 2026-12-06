// Build scripts load this file as raw .ts under Node, so it imports nothing but zod.
import { z } from 'zod'

export const MIOD_PROFILE_PREFLIGHT_FLAG = '--miod-profile-state-preflight'
export const MIOD_STARTUP_PREFLIGHT_FLAG = '--miod-startup-preflight'
export const MIOD_PROFILE_PREFLIGHT_TIMEOUT_MS = 90_000
// Server startup follows the disposable native/SQLite probe on every bundled launch.
export const MIOD_STARTUP_READINESS_TIMEOUT_MS = MIOD_PROFILE_PREFLIGHT_TIMEOUT_MS + 90_000

export const MIOD_PREFLIGHT_RUNTIMES = ['node', 'bun'] as const

/** The runtime the caller launched; the candidate must prove it ran under exactly this one. */
export type MiodPreflightRuntimeIdentity = {
  runtime: (typeof MIOD_PREFLIGHT_RUNTIMES)[number]
  runtimeVersion: string
}

export const miodProfilePreflightResponseSchema = z.lazy(() =>
  z.object({
    type: z.literal('mio_profile_state_ready'),
    nonce: z.string().uuid(),
    runtime: z.enum(MIOD_PREFLIGHT_RUNTIMES),
    runtimeVersion: z.string().min(1),
    artifactVersion: z.string().regex(/^\d+\.\d+\.\d+\+[a-f0-9]{12}$/),
    sqliteVersion: z.string().min(1),
    revision: z.number().int().positive(),
    /** Daemon generations alive under the served data root, when asked; null when unverifiable. */
    liveDaemonProtocols: z.array(z.number().int().positive()).nullable().optional()
  })
)

export type MiodProfilePreflightResponse = z.infer<typeof miodProfilePreflightResponseSchema>

/** A fresh challenge prevents stale or unrelated output from admitting a candidate. */
export function parseMiodProfilePreflight(
  output: string,
  nonce: string,
  expected: MiodPreflightRuntimeIdentity,
  artifactVersion?: string
): MiodProfilePreflightResponse {
  const response = miodProfilePreflightResponseSchema.parse(JSON.parse(output.trim()))
  if (
    response.nonce !== nonce ||
    response.runtime !== expected.runtime ||
    response.runtimeVersion !== expected.runtimeVersion ||
    (artifactVersion !== undefined && response.artifactVersion !== artifactVersion)
  ) {
    throw new Error('Profile preflight did not run under the expected candidate runtime')
  }
  return response
}
