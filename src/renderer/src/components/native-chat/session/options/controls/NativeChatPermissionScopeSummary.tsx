import { CircleCheck, CircleHelp, Hand, ShieldCheck, type LucideIcon } from 'lucide-react'
import { SecuritySurface } from '@/components/ui/security-surface'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type { Translate } from '@/i18n/use-translate'
import { nativeChatPermissionModeLabel } from './native-chat-permission-mode-labels'
import type {
  NativeChatPermissionScope,
  NativeChatPermissionScopeCategory,
  NativeChatPermissionScopeOutcome,
  NativeChatPermissionScopeRow
} from './native-chat-permission-scope-model'

function categoryLabel(category: NativeChatPermissionScopeCategory, t: Translate): string {
  switch (category) {
    case 'reads':
      return t('components.native-chat.composer.permissionScopeReads', 'Reads & search')
    case 'edits':
      return t('components.native-chat.composer.permissionScopeEdits', 'File edits')
    case 'shell':
      return t('components.native-chat.composer.permissionScopeShell', 'Shell & commands')
    case 'external':
      return t('components.native-chat.composer.permissionScopeExternal', 'External / MCP tools')
  }
}

const OUTCOME_ICONS: Record<NativeChatPermissionScopeOutcome, LucideIcon> = {
  auto: CircleCheck,
  ask: Hand,
  review: ShieldCheck,
  'host-policy': CircleHelp
}

function outcomeLabel(
  outcome: NativeChatPermissionScopeOutcome,
  t: Translate
): { label: string; spoken: string } {
  switch (outcome) {
    case 'auto': {
      const label = t('components.native-chat.composer.permissionScopeAuto', 'Automatic')
      return { label, spoken: label }
    }
    case 'ask': {
      const label = t('components.native-chat.composer.permissionScopeAsk', 'Asks you')
      return { label, spoken: label }
    }
    case 'review': {
      const label = t('components.native-chat.composer.permissionScopeReview', 'Reviewed for you')
      return { label, spoken: label }
    }
    case 'host-policy': {
      const label = t('components.native-chat.composer.permissionScopeHost', 'Host policy')
      return {
        label,
        spoken: t(
          'components.native-chat.composer.permissionScopeHostSpoken',
          'Follows host policy; unknown'
        )
      }
    }
  }
}

function detailLabel(row: NativeChatPermissionScopeRow, t: Translate): string | null {
  if (row.detail === 'file-commands') {
    return t(
      'components.native-chat.composer.permissionScopeFileCommands',
      'File commands run; the rest asks'
    )
  }
  if (row.detail === 'mcp-access') {
    return t(
      'components.native-chat.composer.permissionScopeMcpAccess',
      'MCP servers keep their own access'
    )
  }
  return null
}

function scopeSourceLine(
  scope: NativeChatPermissionScope,
  agent: string | null | undefined,
  t: Translate
): string {
  if (scope.source === 'unknown') {
    return t(
      'components.native-chat.composer.permissionScopeUnknownSource',
      'Mio has no capability list for this mode; the host decides every category.'
    )
  }
  const mode = scope.namedMode
    ? nativeChatPermissionModeLabel(scope.namedMode, t)
    : t('components.native-chat.composer.permissions', 'Permissions')
  if (scope.source === 'agent-settings' && agent) {
    return t(
      'components.native-chat.composer.permissionScopeAgentSettingsSource',
      'From {{agent}} settings, which currently reports {{mode}}.',
      { agent, mode }
    )
  }
  return t(
    'components.native-chat.composer.permissionScopeModeSource',
    'For {{mode}} only. The host can still ask before any action.',
    { mode }
  )
}

/** Read-only capability breakdown for the shown mode; host descriptors never declare finer scope. */
export function NativeChatPermissionScopeSummary({
  scope,
  agent
}: {
  scope: NativeChatPermissionScope
  agent?: string | null
}): React.JSX.Element {
  const t = useTranslate()
  const sourceLine = scopeSourceLine(scope, agent, t)
  return (
    <SecuritySurface>
      <div
        data-native-chat-permission-scope=""
        aria-live="polite"
        className="mt-1 border-t border-border px-2.5 pt-2 pb-1.5"
      >
        <p className="text-3xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('components.native-chat.composer.permissionScopeTitle', 'Effective scope')}
        </p>
        <ul aria-label={sourceLine} className="mt-1 space-y-0.5">
          {scope.rows.map((row) => {
            const Icon = OUTCOME_ICONS[row.outcome]
            const { label, spoken } = outcomeLabel(row.outcome, t)
            const detail = detailLabel(row, t)
            return (
              <li key={row.category} className="flex gap-2 py-0.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs text-foreground">
                    {categoryLabel(row.category, t)}
                  </span>
                  {detail ? (
                    <span className="block text-3xs text-muted-foreground">{detail}</span>
                  ) : null}
                </span>
                <span
                  className={cn(
                    'flex shrink-0 items-center gap-1 self-start pt-0.5 text-2xs',
                    row.outcome === 'host-policy' ? 'text-muted-foreground' : 'text-foreground'
                  )}
                >
                  <Icon aria-hidden className="size-3" />
                  <span>{label}</span>
                </span>
                <span className="sr-only">{spoken}</span>
              </li>
            )
          })}
        </ul>
        <p className="mt-1 text-2xs text-muted-foreground">{sourceLine}</p>
      </div>
    </SecuritySurface>
  )
}
