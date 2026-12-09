import { Server } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { agentCliProductName } from '@/components/agent-cli-update/agent-cli-product-name'
import type { SessionOptionsCliUpdate } from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import { nativeChatModelDescription } from './native-chat-model-description'

export type NativeChatModelPreviewSelection = {
  value: string
  label: string
  description?: string
  legacy?: true
  /** A catalog model whose CLI Update row is listed rather than a pickable choice. */
  needsUpdate?: { minVersion: string }
}

/** The highlighted model's real catalog facts: description, id, currency, and any update warning. */
export function NativeChatModelPreviewStrip({
  selection,
  currentValue,
  readOnly,
  cliUpdate
}: {
  selection: NativeChatModelPreviewSelection | null
  currentValue: string | undefined
  readOnly: boolean
  cliUpdate?: SessionOptionsCliUpdate
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!selection) {
    return null
  }
  const current = selection.value === currentValue
  const description = nativeChatModelDescription(selection.value, selection.description, t)
  const updating = cliUpdate?.phase === 'running'
  return (
    <div
      data-native-chat-model-preview={selection.value}
      className="min-h-19 border-b border-border/50 px-3 py-2"
    >
      <div className="flex min-w-0 items-start justify-between gap-2">
        <span className="min-w-0 break-words text-sm font-medium text-foreground">
          {selection.label}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {current ? (
            <span className="rounded-sm border border-border px-1 py-px text-3xs text-muted-foreground">
              {t('components.native-chat.modelPreview.current', 'Current')}
            </span>
          ) : null}
          {selection.legacy ? (
            <span className="rounded-sm border border-border px-1 py-px text-3xs text-muted-foreground">
              {t('components.native-chat.modelPreview.legacy', 'Legacy')}
            </span>
          ) : null}
        </span>
      </div>
      <div className="mt-0.5 break-words font-mono text-2xs text-muted-foreground">
        {selection.value}
      </div>
      {description ? (
        <p className="mt-1 line-clamp-2 break-words text-xs text-muted-foreground">{description}</p>
      ) : null}
      {selection.needsUpdate ? (
        <p className="mt-1.5 flex items-start gap-1.5 break-words text-2xs text-muted-foreground">
          <Server aria-hidden className="mt-px size-3 shrink-0" />
          {cliUpdate
            ? t(
                updating
                  ? 'components.native-chat.modelPreview.updating'
                  : 'components.native-chat.modelPreview.needsUpdate',
                updating
                  ? 'Updating {{product}} to unlock this model…'
                  : 'Needs {{product}} {{version}} or later. Mio updates the chat host’s own CLI.',
                {
                  product: agentCliProductName(cliUpdate.agent, t),
                  version: selection.needsUpdate.minVersion
                }
              )
            : null}
        </p>
      ) : readOnly ? (
        <p className="mt-1.5 flex items-start gap-1.5 break-words text-2xs text-muted-foreground">
          <Server aria-hidden className="mt-px size-3 shrink-0" />
          {t(
            'components.native-chat.modelPreview.readOnly',
            'Mio can show this model but cannot change it here.'
          )}
        </p>
      ) : null}
    </div>
  )
}
