import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { z } from 'zod'
import { OptionalFiniteNumber } from './rpc-param-primitives'

export const UsageProvider = lazyZodSchema(() => z.enum(['claude', 'codex', 'opencode', 'muse']))
export const UsageScope = lazyZodSchema(() => z.enum(['orca', 'all']))
export const UsageRange = lazyZodSchema(() => z.enum(['7d', '30d', '90d', 'all']))
export const UsageBreakdownKind = lazyZodSchema(() => z.enum(['model', 'project']))

export const UsageProviderParams = lazyZodSchema(() =>
  z.object({ provider: UsageProvider }).strict()
)

export const UsageSetEnabledParams = lazyZodSchema(() =>
  UsageProviderParams.extend({
    enabled: z.boolean()
  }).strict()
)

export const UsageRefreshParams = lazyZodSchema(() =>
  UsageProviderParams.extend({
    force: z.boolean().optional()
  }).strict()
)

export const UsageQueryParams = lazyZodSchema(() =>
  UsageProviderParams.extend({
    scope: UsageScope,
    range: UsageRange
  }).strict()
)

export const UsageSnapshotParams = lazyZodSchema(() =>
  UsageQueryParams.extend({
    limit: OptionalFiniteNumber
  }).strict()
)

export const UsageBreakdownParams = lazyZodSchema(() =>
  UsageQueryParams.extend({
    kind: UsageBreakdownKind
  }).strict()
)

export const UsageRecentSessionsParams = lazyZodSchema(() =>
  UsageQueryParams.extend({
    limit: OptionalFiniteNumber
  }).strict()
)
