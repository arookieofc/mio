import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import type {
  ClaudeManagedAccount,
  CodexManagedAccount
} from '../../shared/agent-accounts/managed-account-types'
import { applyProviderAccountViewOrder } from '../../shared/agent-accounts/provider-account-order'
import { SettingsUpdate } from '../../shared/rpc-contract/client-ui/client-settings-params'
import { closeTestStores, createStore, testState, writeDataFile } from './persistence-test-harness'

function account(id: string) {
  return { id, email: `${id}@example.com`, createdAt: 1, updatedAt: 1, lastAuthenticatedAt: 1 }
}

function claude(id: string): ClaudeManagedAccount {
  return { ...account(id), managedAuthPath: `/fixture/${id}`, authMethod: 'subscription-oauth' }
}

function codex(id: string): CodexManagedAccount {
  return { ...account(id), managedHomePath: `/fixture/${id}` }
}

it('persists each provider order across roster edits and rejects a stale permutation', async () => {
  testState.dir = mkdtempSync(join(tmpdir(), 'mio-provider-account-order-'))
  try {
    const work = claude('work')
    const wsl = { ...claude('wsl'), managedAuthRuntime: 'wsl' as const, wslDistro: 'Ubuntu' }
    const personal = claude('personal')
    const roster = [work, wsl, personal]
    writeDataFile({
      schemaVersion: 1,
      settings: {
        claudeManagedAccounts: roster,
        codexManagedAccounts: [codex('first'), codex('second')],
        activeClaudeManagedAccountId: 'work'
      }
    })
    const store = createStore()
    const next = applyProviderAccountViewOrder(roster, ['personal', 'work'])
    store.updateSettings(SettingsUpdate.parse({ providerAccountOrder: { claude: next } }))
    expect(store.getSettings().providerAccountOrder?.claude).toEqual(['personal', 'wsl', 'work'])
    store.updateSettings(
      SettingsUpdate.parse({ providerAccountOrder: { codex: ['second', 'first'] } })
    )
    store.updateSettings({ claudeManagedAccounts: [work, personal, claude('side')] })
    const beforeStaleWrite = store.getSettings()
    expect(() =>
      store.updateSettings({ providerAccountOrder: { claude: ['wsl', 'work', 'personal'] } })
    ).toThrow('Accounts changed')
    expect(store.getSettings()).toBe(beforeStaleWrite)
    await store.flushAsync()
    await closeTestStores()

    const reopened = createStore().getSettings()
    expect(reopened.providerAccountOrder).toEqual({
      claude: ['personal', 'work', 'side'],
      codex: ['second', 'first']
    })
    expect(reopened.activeClaudeManagedAccountId).toBe('work')
  } finally {
    await closeTestStores()
    rmSync(testState.dir, { recursive: true, force: true })
  }
})
