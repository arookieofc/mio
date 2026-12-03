import type { MioRuntimeService } from '../../mio-runtime'

export const availableRevealWorkspace: MioRuntimeService['prepareStructuredAgentSessionRevealWorkspace'] =
  async () => ({
    current: () => true,
    check: () => {},
    release: Object.assign(() => {}, { isCurrent: () => true })
  })
