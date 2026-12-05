// Use main’s real command model for paired editor handover, including idempotent reopen and taken-ID refusal; publish frame before reply.

import type { LayoutApplyReply } from '../../../../../../shared/workspace-layout/workspace-layout-command-types'

type Refusal = Extract<LayoutApplyReply, { ok: false }>['code']

/** `apply`: main applies it; `pending`: no answer until `release`; `throw`: the call fails. */
export type ServerAnswer = 'apply' | 'pending' | 'throw' | { refuse: Refusal }
