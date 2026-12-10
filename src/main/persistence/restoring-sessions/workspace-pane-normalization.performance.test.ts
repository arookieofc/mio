import { tmpdir } from 'node:os'
import { expect, it } from 'vitest'
import { getDefaultPersistedState } from '../../../shared/mio-profiles/constants'
import { isTerminalLeafId } from '../../../shared/workspace-layout/stable-pane-id'
import { normalizePersistedPaneIdentityState } from './workspace-pane-normalization'

it('migrates a live legacy pane without enumerating unrelated mark history', () => {
  const state = getDefaultPersistedState(tmpdir())
  state.workspaceSession.terminalLayoutsByTabId = {
    terminal: { root: { type: 'leaf', leafId: '1' }, activeLeafId: '1', expandedLeafId: null }
  }
  const historical = new Proxy(
    { 'closed:00000000-0000-4000-8000-000000000001': 17 },
    {
      ownKeys() {
        throw new Error('Unrelated pane history was enumerated')
      }
    }
  )
  state.ui.acknowledgedAgentsByPaneKey = historical
  state.ui.activityClearedAtByPaneKey = { 'terminal:1': 41 }
  state.ui.manuallyUnreadTurnsByPaneKey = historical

  const { state: migrated } = normalizePersistedPaneIdentityState(state, { registerAliases: false })
  const leafId = migrated.workspaceSession.terminalLayoutsByTabId?.terminal?.activeLeafId ?? ''
  expect(isTerminalLeafId(leafId)).toBe(true)
  expect(migrated.ui.activityClearedAtByPaneKey).toEqual({ [`terminal:${leafId}`]: 41 })
  expect(migrated.ui.acknowledgedAgentsByPaneKey).toBe(historical)
  expect(migrated.ui.manuallyUnreadTurnsByPaneKey).toBe(historical)
})
