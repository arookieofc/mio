import type { RuntimeClientEvent } from '../../../../shared/remote-runtime/session-graph/runtime-client-events'

export type PullRequestChange = Omit<
  Extract<RuntimeClientEvent, { type: 'pullRequestChanged' }>,
  'type'
>
