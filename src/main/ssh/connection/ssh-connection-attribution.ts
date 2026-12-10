/** A cancelled attempt closes only transports it opened without newer adoption; replacement connects and tunnels may share the pool. */
import { AsyncLocalStorage } from 'node:async_hooks'
import type { SshConnection } from './ssh-connection'

const scope = new AsyncLocalStorage<symbol>()
const openers = new WeakMap<SshConnection, symbol>()
const adopters = new WeakMap<SshConnection, symbol>()
// A tunnel built outside any connect attempt (a restore, a lifecycle action) owns its transport.
const BACKGROUND_OWNER = Symbol('ssh-connection-background-owner')

/** Work that reuses a pooled transport relies on it, so it becomes that transport's latest owner. */
export function recordSshConnectionReused(connection: SshConnection): void {
  const owner = scope.getStore()
  if (owner) {
    adopters.set(connection, owner)
  }
}

export function recordSshConnectionOpened(connection: SshConnection): void {
  const owner = scope.getStore()
  if (owner) {
    openers.set(connection, owner)
  }
}

/** The latest user of a pooled transport; a tunnel outside any attempt counts as its own owner. */
export function adoptSshConnection(connection: SshConnection, owner?: symbol): void {
  adopters.set(connection, owner ?? scope.getStore() ?? BACKGROUND_OWNER)
}
