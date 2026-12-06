import { withStatusTransaction } from '../status-transaction/status-transaction-boundary'
import { create, type StateCreator } from 'zustand'
import type { AppState } from '../types'

import { createAppStoreSlices } from '../app-store-slices'
import type { createTerminalSlice } from '../terminals/create-terminal-slice'
import '@/i18n/i18n'
import { withEditorBufferRecords } from '../slices/editor/buffers/editor-buffer-record-lifecycle'
import { withAgentConversationRetention } from '../slices/agent-status/conversation/agent-conversation-retention'
import { TEST_REPO } from '../repos/repo.test-fixture'
import { resetProviderRuntimeSessionGenerationForTests } from '@/runtime/hosts/observations/provider-runtime-context'
import { markHydratedBrowserPageHandles } from '../slices/browser/hosts/browser-initialization-presentation-ownership'

const withTestStorePolicies = (creator: StateCreator<AppState, [], []>, check: boolean) =>
  withStatusTransaction(withEditorBufferRecords(withAgentConversationRetention(creator), check))

export function createTestStore(
  isClaudeAgent: Parameters<typeof createTerminalSlice>[3] = undefined
) {
  // Why: the session generation is module state; a shared test worker would carry another file's bumps into this store.
  resetProviderRuntimeSessionGenerationForTests()
  // Why the record middleware: views of one file share a record only through it, as in the app.
  return create<AppState>()(
    withTestStorePolicies((...a) => createAppStoreSlices(...a, isClaudeAgent), true)
  )
}

export function seedStore(
  store: ReturnType<typeof createTestStore>,
  state: Partial<AppState>
): void {
  // Centralize fixture to keep cascade suites within max-lines limits without suppressing growth checks.
  if (
    state.remoteBrowserPageHandlesByPageId &&
    state.remoteBrowserPageHandlesByPageId !== store.getState().remoteBrowserPageHandlesByPageId
  ) {
    markHydratedBrowserPageHandles(state.remoteBrowserPageHandlesByPageId)
  }
  store.setState({
    repos: [{ ...TEST_REPO, executionHostId: 'local' }],
    ...state
  })
}
