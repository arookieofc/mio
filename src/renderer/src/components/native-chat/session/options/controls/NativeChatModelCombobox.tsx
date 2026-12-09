import { useEffect, useMemo, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { nativeChatModelDescription } from './native-chat-model-description'
import { useTranslate } from '@/i18n/use-translate'
import type {
  SessionOptionsCliUpdate,
  SessionOptionSelectChoice
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import { nativeChatSessionChoiceLabel } from '../../../../../../../shared/native-chat/input/session-options/native-chat-session-option-labels'
import {
  nativeChatModelSearchIndex,
  nativeChatModelSearchMatcher,
  nativeChatModelSearchText
} from '../../../../../../../shared/native-chat/input/session-options/native-chat-model-search'
import { sayNativeChatSessionOptionTranslated as say } from './native-chat-session-option-labels-text'
import { NativeChatSessionOptionChoiceBody } from './NativeChatSessionOptionChoiceBody'
import { NativeChatSessionOptionWriteGroup } from './NativeChatSessionOptionWriteGroup'
import { AgentPickerLegacyModelsToggle } from '../../../../agent/AgentPickerLegacyModelsToggle'
import { useLegacyModelsExpanded } from '../../../../agent/use-legacy-models-expanded'
import { NativeChatModelNeedsCliUpdateRow } from './NativeChatModelNeedsCliUpdateRow'
import {
  NativeChatModelPreviewStrip,
  type NativeChatModelPreviewSelection
} from './NativeChatModelPreviewStrip'

type NativeChatModelComboboxProps = {
  choices: readonly SessionOptionSelectChoice[]
  currentValue: string | undefined
  /** Choices stay listed and searchable, but cannot be picked. */
  readOnly: boolean
  readOnlyReason: string | null
  /** A write is in flight; the rows take no pick until it settles, and the search stays usable. */
  busy: boolean
  /** Called for a model other than the current one; the list stays as it is. */
  onSelect: (value: string) => void
  /** The chat host's own CLI, too old for models on Mio's list. */
  cliUpdate?: SessionOptionsCliUpdate
}

export function NativeChatModelCombobox({
  choices,
  currentValue,
  readOnly,
  readOnlyReason,
  busy,
  onSelect,
  cliUpdate
}: NativeChatModelComboboxProps): React.JSX.Element {
  const t = useTranslate()
  const searchLabel = t('components.native-chat.composer.searchModels', 'Search models…')
  const search = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [highlighted, setHighlighted] = useState(currentValue ?? '')
  // A host-side model change while the list is open moves the preview with it.
  useEffect(() => setHighlighted(currentValue ?? ''), [currentValue])
  const [legacyExpanded, toggleLegacy] = useLegacyModelsExpanded(
    choices.some((choice) => choice.value === currentValue && choice.legacy)
  )
  const matcher = useMemo(() => nativeChatModelSearchMatcher(query), [query])
  // A query of only "/" or "-" filters nothing, so it browses rather than revealing search-only rows.
  const searching = matcher !== null
  // Built on a list's first search and reused after; cmdk asks for every row on every keystroke.
  const searchTexts = searching
    ? nativeChatModelSearchIndex(choices, (choice) => nativeChatSessionChoiceLabel(choice, say))
    : null
  // Why not cmdk's scorer: it matches scattered letters and reorders the host's list.
  const modelChoiceFilter = (value: string, search: string, keywords?: string[]): number => {
    const matches = search === query ? matcher : nativeChatModelSearchMatcher(search)
    if (!matches) {
      return 1
    }
    const text = searchTexts?.get(value) ?? nativeChatModelSearchText([value, ...(keywords ?? [])])
    return matches(text) ? 1 : 0
  }
  // Membership ignores the selection, so picking a model never moves rows in the open list.
  const folded = (choice: SessionOptionSelectChoice) => !searching && Boolean(choice.legacy)
  // The current value stays listed even while a pending pick still carries its hidden flag.
  const listed = choices.filter(
    (choice) => searching || !choice.hidden || choice.value === currentValue
  )
  const legacyChoices = listed.filter(folded)
  // A model the CLI already lists is pickable, whatever the list says it needs.
  const needsUpdate = cliUpdate
    ? cliUpdate.models.filter((model) => !choices.some((choice) => choice.value === model.id))
    : []
  const previewSelection = (): NativeChatModelPreviewSelection | null => {
    const choice = choices.find((candidate) => candidate.value === highlighted)
    if (choice) {
      return {
        value: choice.value,
        label: nativeChatSessionChoiceLabel(choice, say),
        description: choice.description,
        legacy: choice.legacy
      }
    }
    const updateId = highlighted.startsWith('cli-update:') ? highlighted.slice(11) : null
    const updateModel =
      updateId && cliUpdate ? needsUpdate.find((model) => model.id === updateId) : undefined
    if (updateModel) {
      return {
        value: updateModel.id,
        label: updateModel.name,
        needsUpdate: { minVersion: updateModel.minVersion }
      }
    }
    const current = choices.find((candidate) => candidate.value === currentValue)
    return current
      ? {
          value: current.value,
          label: nativeChatSessionChoiceLabel(current, say),
          description: current.description,
          legacy: current.legacy
        }
      : null
  }
  const renderChoice = (choice: SessionOptionSelectChoice) => {
    const label = nativeChatSessionChoiceLabel(choice, say)
    const current = choice.value === currentValue
    return (
      <CommandItem
        key={choice.value}
        value={choice.value}
        keywords={[label, choice.description ?? '']}
        selection="palette"
        disabled={readOnly}
        aria-current={current || undefined}
        onPointerEnter={() => setHighlighted(choice.value)}
        onFocus={() => setHighlighted(choice.value)}
        onSelect={() => {
          if (!current) {
            onSelect(choice.value)
          }
        }}
      >
        <NativeChatSessionOptionChoiceBody
          label={label}
          description={nativeChatModelDescription(choice.value, choice.description, t)}
        />
        {/* Reserve the check slot so selecting a model cannot rewrap its label. */}
        <span className="ml-auto flex size-3.5 shrink-0 items-center justify-center">
          {current ? <Check className="size-3.5 text-muted-foreground" /> : null}
        </span>
      </CommandItem>
    )
  }
  return (
    <Command
      surface="inline"
      density="menu"
      label={searchLabel}
      filter={modelChoiceFilter}
      value={highlighted}
      onValueChange={setHighlighted}
    >
      <NativeChatModelPreviewStrip
        selection={previewSelection()}
        currentValue={currentValue}
        readOnly={readOnly}
        cliUpdate={cliUpdate}
      />
      <CommandInput ref={search} placeholder={searchLabel} value={query} onValueChange={setQuery} />
      {readOnly && readOnlyReason ? (
        <div className="px-3 py-1.5 text-xs text-muted-foreground">{readOnlyReason}</div>
      ) : null}
      <CommandList
        animateHeight
        className="max-h-[min(233px,60vh)] h-[min(var(--cmdk-list-height),233px,60vh)]"
        // cmdk rows override inherited aria-disabled, so announce pending writes on the list too.
        aria-busy={busy}
        // Keep focus in search; model changes can remove or disable the clicked option.
        onMouseDown={(event) => {
          event.preventDefault()
          search.current?.focus()
        }}
      >
        <CommandEmpty>
          {t('components.native-chat.composer.noModelsMatch', 'No models match your search.')}
        </CommandEmpty>
        <NativeChatSessionOptionWriteGroup busy={busy}>
          <CommandGroup>
            {/* One keyed array, so a row moving between sections keeps its highlight. */}
            {[
              ...(cliUpdate
                ? needsUpdate.map((model) => (
                    // Why the wrapper: cmdk owns the row's pointer handlers; the preview needs entry.
                    <div
                      key={`cli-update:${model.id}`}
                      onPointerEnter={() => setHighlighted(`cli-update:${model.id}`)}
                    >
                      <NativeChatModelNeedsCliUpdateRow model={model} update={cliUpdate} />
                    </div>
                  ))
                : []),
              ...listed.filter((choice) => !folded(choice)).map(renderChoice),
              ...(legacyExpanded ? legacyChoices.map(renderChoice) : []),
              <AgentPickerLegacyModelsToggle
                key="legacy-toggle"
                total={legacyChoices.length}
                expanded={legacyExpanded}
                selection="palette"
                onToggle={toggleLegacy}
              />
            ]}
          </CommandGroup>
        </NativeChatSessionOptionWriteGroup>
      </CommandList>
    </Command>
  )
}
