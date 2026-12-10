import type { ReactElement } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import type { NativeChatSubagentEntry } from '../../../../../shared/native-chat/native-chat-types'
import type { NativeChatSubagentRow } from '../../../../../shared/native-chat/transcript/native-chat-transcript-projection'
import { normalizeSubagentState } from '../../../../../shared/native-chat/transcript/subagents/native-chat-subagent-summary'
import { NativeChatSubagentStatusIcon } from './NativeChatSubagentStatusIcon'
import { sayNativeChatSubagentStateHeading } from './native-chat-subagent-group-words-text'
import type { NativeChatSubagentSwitcherItem } from './native-chat-subagent-switcher-items'

const MAIN_AGENT = ''

export type NativeChatSubagentNavigationProps = {
  /** The spawn chain down to the open subagent, outermost first. */
  chain: readonly string[]
  /** Every subagent the session names, in roster order. */
  entries: ReadonlyMap<string, NativeChatSubagentEntry>
  subagentRows: ReadonlyMap<string, readonly NativeChatSubagentRow[]>
  onOpen: (agentId: string | null) => void
}

export function NativeChatSubagentSwitcherMenu({
  agentId,
  mainAgent,
  items,
  entries,
  onOpen,
  children
}: Pick<NativeChatSubagentNavigationProps, 'entries' | 'onOpen'> & {
  agentId: string
  mainAgent: string
  items: readonly NativeChatSubagentSwitcherItem[]
  children: ReactElement
}): React.JSX.Element {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80">
        <DropdownMenuRadioGroup
          value={agentId}
          onValueChange={(value) => onOpen(value === MAIN_AGENT ? null : value)}
        >
          <DropdownMenuRadioItem value={MAIN_AGENT}>{mainAgent}</DropdownMenuRadioItem>
          <DropdownMenuSeparator />
          {items.map((item) => {
            const listed = entries.get(item.id)
            const listedState = listed ? normalizeSubagentState(listed.state) : null
            return (
              <DropdownMenuRadioItem
                key={item.id}
                value={item.id}
                aria-current={item.id === agentId ? 'true' : undefined}
                style={{ paddingInlineStart: `${2 + item.depth * 0.875}rem` }}
              >
                <span className="flex size-3 shrink-0 items-center justify-center">
                  {listedState ? <NativeChatSubagentStatusIcon state={listedState} /> : null}
                </span>
                <span className="line-clamp-2 min-w-0 flex-1 break-words">{item.label}</span>
                {listedState ? (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {sayNativeChatSubagentStateHeading(listedState)}
                  </span>
                ) : null}
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
