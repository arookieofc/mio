import { z } from 'zod'

const environmentSchema = z.object({
  PORT: z.coerce.number().int().positive().max(65_535).default(8080),
  MIO_RELAY_FENCE_PROJECT: z.string().regex(/^[a-z][a-z0-9-]{4,29}$/),
  MIO_RELAY_FENCE_STATE_BUCKET: z.string().min(3).max(222),
  MIO_RELAY_FENCE_LEASE_OBJECT: z.string().min(1).max(512),
  MIO_RELAY_FENCE_DIRECTOR_ORIGIN: z.string().url(),
  MIO_RELAY_FENCE_ADMIN_AUDIENCE: z.string().url(),
  MIO_RELAY_FENCE_REQUESTER_SERVICE_ACCOUNT: z.string().email(),
  MIO_RELAY_FENCE_RUNTIME_SERVICE_ACCOUNT: z.string().email(),
  MIO_RELAY_FENCE_SOURCE_CELL_ID: z.string().regex(/^[a-z][a-z0-9-]{0,127}$/),
  MIO_RELAY_FENCE_FAILED_TARGET_CELL_ID: z
    .string()
    .regex(/^[a-z][a-z0-9-]{0,127}$/),
  MIO_RELAY_FENCE_REPLACEMENT_TARGET_CELL_ID: z
    .string()
    .regex(/^[a-z][a-z0-9-]{0,127}$/),
  MIO_RELAY_FENCE_IMAGE_COMMIT: z.string().regex(/^[a-f0-9]{40}$/),
  // Resolved against the broker's working directory, which the image sets to the copied tree root.
  MIO_RELAY_FENCE_TERRAFORM_DIR: z.string().min(1).default('infra/terraform'),
  MIO_RELAY_FENCE_UNOBSERVED_CONNECTION_BOUND: z.coerce
    .number()
    .int()
    .nonnegative()
    .max(499),
  MIO_RELAY_FENCE_CONNECTION_CEILING: z.coerce
    .number()
    .int()
    .positive()
    .max(600)
    .default(600)
})

export type RelayFenceBrokerConfig = {
  port: number
  project: string
  stateBucket: string
  leaseObject: string
  directorOrigin: string
  adminAudience: string
  requesterServiceAccount: string
  runtimeServiceAccount: string
  sourceCellId: string
  failedTargetCellId: string
  replacementTargetCellId: string
  imageCommit: string
  terraformDir: string
  unobservedConnectionBound: number
  connectionCeiling: number
}

export function loadConfig(
  environment: NodeJS.ProcessEnv = process.env
): RelayFenceBrokerConfig {
  const parsed = environmentSchema.parse(environment)
  const director = new URL(parsed.MIO_RELAY_FENCE_DIRECTOR_ORIGIN)
  const audience = new URL(parsed.MIO_RELAY_FENCE_ADMIN_AUDIENCE)
  if (
    director.origin !== parsed.MIO_RELAY_FENCE_DIRECTOR_ORIGIN ||
    audience.origin !== director.origin ||
    audience.pathname !== '/v1/admin/drain' ||
    audience.search ||
    audience.hash
  ) {
    throw new Error('broker director and admin audience must use the canonical drain origin')
  }
  const cells = new Set([
    parsed.MIO_RELAY_FENCE_SOURCE_CELL_ID,
    parsed.MIO_RELAY_FENCE_FAILED_TARGET_CELL_ID,
    parsed.MIO_RELAY_FENCE_REPLACEMENT_TARGET_CELL_ID
  ])
  if (cells.size !== 3) throw new Error('broker cells must be distinct')
  return {
    port: parsed.PORT,
    project: parsed.MIO_RELAY_FENCE_PROJECT,
    stateBucket: parsed.MIO_RELAY_FENCE_STATE_BUCKET,
    leaseObject: parsed.MIO_RELAY_FENCE_LEASE_OBJECT,
    directorOrigin: parsed.MIO_RELAY_FENCE_DIRECTOR_ORIGIN,
    adminAudience: parsed.MIO_RELAY_FENCE_ADMIN_AUDIENCE,
    requesterServiceAccount: parsed.MIO_RELAY_FENCE_REQUESTER_SERVICE_ACCOUNT,
    runtimeServiceAccount: parsed.MIO_RELAY_FENCE_RUNTIME_SERVICE_ACCOUNT,
    sourceCellId: parsed.MIO_RELAY_FENCE_SOURCE_CELL_ID,
    failedTargetCellId: parsed.MIO_RELAY_FENCE_FAILED_TARGET_CELL_ID,
    replacementTargetCellId: parsed.MIO_RELAY_FENCE_REPLACEMENT_TARGET_CELL_ID,
    imageCommit: parsed.MIO_RELAY_FENCE_IMAGE_COMMIT,
    terraformDir: parsed.MIO_RELAY_FENCE_TERRAFORM_DIR,
    unobservedConnectionBound:
      parsed.MIO_RELAY_FENCE_UNOBSERVED_CONNECTION_BOUND,
    connectionCeiling: parsed.MIO_RELAY_FENCE_CONNECTION_CEILING
  }
}
