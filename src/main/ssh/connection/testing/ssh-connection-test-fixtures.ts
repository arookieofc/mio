import { vi } from 'vitest'
import type { SshConnectionCallbacks } from '../ssh-connection-callbacks'
import type { SshTarget } from '../../../../shared/remote-runtime/ssh/ssh-types'

export function createTarget(overrides?: Partial<SshTarget>): SshTarget {
  return {
    id: 'target-1',
    label: 'Test Server',
    host: 'example.com',
    port: 22,
    username: 'deploy',
    ...overrides
  }
}

export function createCallbacks(
  overrides?: Partial<SshConnectionCallbacks>
): SshConnectionCallbacks {
  return {
    onStateChange: vi.fn(),
    ...overrides
  }
}
