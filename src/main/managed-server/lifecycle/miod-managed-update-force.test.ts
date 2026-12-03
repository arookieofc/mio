import { describe, expect, it } from 'vitest'
import type { MiodTerminalCensus } from '../../../shared/remote-runtime/miod-lifecycle/miod-terminal-census'
import { emptyMiodActivationRecord } from '../activation/miod-activation-record'
import { CURRENT_MIOD_DAEMON_PROTOCOL } from '../activation/miod-daemon-protocol-crossing'
import { planMiodUpdate } from '../activation/miod-update-plan'
import { managedMiodUpdateForce } from './miod-managed-update-decision'

// What a released miod answers when its daemon never started: no session or in-process count.
const OLDER_SERVER_UNCOUNTED: MiodTerminalCensus = {
  liveSessions: null,
  startedSinceActivation: null,
  daemonProtocolVersion: null,
  answered: true
}

function planWith(force: ReturnType<typeof managedMiodUpdateForce>) {
  return planMiodUpdate({
    record: { ...emptyMiodActivationRecord(), active: 'v1' },
    candidateVersion: 'v2',
    census: OLDER_SERVER_UNCOUNTED,
    candidateDaemonProtocol: CURRENT_MIOD_DAEMON_PROTOCOL,
    // The candidate proved no daemon alive: the only terminals left run inside miod.
    hostDaemonProtocols: [],
    force
  })
}

describe('managedMiodUpdateForce', () => {
  it('keeps a bare force (CLI --force) deferring over an uncounted census', () => {
    const force = managedMiodUpdateForce({ force: true })
    expect(force).toBe('live-terminals')
    expect(planWith(force)).toMatchObject({ action: 'defer', forceable: true })
  })

  it('lets a confirmed force (CLI --force --yes) pass once no daemon is alive', () => {
    const force = managedMiodUpdateForce({ force: true, endInProcessTerminals: true })
    expect(force).toBe(true)
    expect(planWith(force)).toMatchObject({ action: 'proceed', preservesLiveDaemon: false })
  })

  it('ignores the confirmation without force', () => {
    expect(managedMiodUpdateForce({ force: false, endInProcessTerminals: true })).toBe(false)
    expect(managedMiodUpdateForce({ endInProcessTerminals: true })).toBeUndefined()
  })

  it('keeps the desktop Update anyway levels', () => {
    expect(
      managedMiodUpdateForce({
        force: true,
        pastLiveTerminals: { incumbentVersion: 'v1', uncounted: true }
      })
    ).toBe(true)
    expect(managedMiodUpdateForce({ pastLiveTerminals: { incumbentVersion: 'v1' } })).toBe(
      'live-terminals'
    )
  })
})
