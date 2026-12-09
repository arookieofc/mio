// The read-only capability breakdown as it sits under the permission menu's modes.
import { defineFixture } from '../../../../../component-fixtures/component-fixture'
import { nativeChatAppearanceStyle } from '../../../appearance/native-chat-appearance-style'
import { NativeChatPermissionScopeSummary } from './NativeChatPermissionScopeSummary'
import { nativeChatPermissionScope } from './native-chat-permission-scope-model'

export const modes = defineFixture({
  width: 320,
  render: () => (
    <div
      className="native-chat-appearance bg-popover p-3 text-popover-foreground"
      style={nativeChatAppearanceStyle({})}
    >
      <NativeChatPermissionScopeSummary
        scope={nativeChatPermissionScope({ mode: 'ask', agent: 'claude' })}
        agent="claude"
      />
      <NativeChatPermissionScopeSummary
        scope={nativeChatPermissionScope({ mode: 'accept-edits', agent: 'claude' })}
        agent="claude"
      />
      <NativeChatPermissionScopeSummary
        scope={nativeChatPermissionScope({ mode: 'auto', agent: 'codex' })}
        agent="codex"
      />
      <NativeChatPermissionScopeSummary
        scope={nativeChatPermissionScope({ mode: 'full-access', agent: 'claude' })}
        agent="claude"
      />
    </div>
  )
})

export const unknown = defineFixture({
  width: 320,
  render: () => (
    <div
      className="native-chat-appearance bg-popover p-3 text-popover-foreground"
      style={nativeChatAppearanceStyle({})}
    >
      <NativeChatPermissionScopeSummary
        scope={nativeChatPermissionScope({ mode: 'own', reported: 'plan', agent: 'antigravity' })}
        agent="antigravity"
      />
      <NativeChatPermissionScopeSummary
        scope={nativeChatPermissionScope({
          mode: 'own',
          reported: 'accept-edits',
          agent: 'claude'
        })}
        agent="claude"
      />
      <NativeChatPermissionScopeSummary
        scope={nativeChatPermissionScope({ mode: undefined, agent: 'codex' })}
        agent="codex"
      />
    </div>
  )
})
