import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MobilePushRegistration } from '../../../shared/notifications/mobile-push-contract'
import { PushDispatcher } from './push-dispatcher'
import type { PushGatewayClient } from './push-gateway-client'

describe('PushDispatcher', () => {
  const NOW = Date.UTC(2026, 0, 1)
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('strips repo/branch names, agent output and worktree paths in redacted delivery mode', () => {
    const sent: unknown[] = []
    const registration: MobilePushRegistration = {
      registrationId: 'reg-1',
      filter: { onlyWhenDesktopAway: false },
      expiresAt: NOW + 60_000
    }
    const client: Pick<PushGatewayClient, 'send'> = {
      send: async ({ notification }) => {
        sent.push(notification)
        return {
          ok: true,
          results: [{ registrationId: registration.registrationId, status: 'queued' }]
        }
      }
    }
    const dispatcher = new PushDispatcher({
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the dispatcher reads only send().
      client: client as PushGatewayClient,
      registry: {
        listDevices: () => [{ deviceId: 'phone-1', pushRegistration: registration }],
        setPushRegistration: () => true
      },
      deliveryMode: 'redacted'
    })
    dispatcher.start()
    dispatcher.enqueue({
      type: 'notification',
      source: 'agent-task-complete',
      title: 'secret-repo / feat-billing',
      body: 'Updated src/billing/invoice.ts and ran pnpm test',
      worktreeId: 'repo-1::/Users/alice/secret-repo',
      paneKey: 'pane-1',
      executionHost: 'runtime:env-1',
      emittedAt: NOW,
      desktopAway: true,
      notificationSeq: 1,
      notificationEpoch: 'epoch'
    })

    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({
      title: 'Mio',
      body: 'An agent finished. Open Mio to view.'
    })
    expect(sent[0]).not.toHaveProperty('worktreeId')
    expect(sent[0]).not.toHaveProperty('paneKey')
    expect(sent[0]).not.toHaveProperty('executionHost')
  })
})
