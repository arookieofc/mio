import { useTranslate } from '@/i18n/use-translate'
import type { MagpieSubscriptionAccount } from '../../../../../shared/magpie/magpie-types'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { formatMagpieTimestamp } from './magpie-usage-format'

export const MAGPIE_ACCOUNTS_SECTION_ID = 'magpie-accounts'

const SWITCH_NEXT_AGENTS = new Set(['claude', 'codex'])

type MagpieAccountsCardProps = {
  accounts: MagpieSubscriptionAccount[] | null
  loading: boolean
  error: string | null
  busyKey: string | null
  onSwitch: (agent: string, target: string) => void
  onRefresh: () => void
}

function accountTarget(user: string): string {
  return user.split('·')[0]?.trim() ?? user.trim()
}

function groupByAgent(
  accounts: MagpieSubscriptionAccount[]
): Map<string, MagpieSubscriptionAccount[]> {
  const groups = new Map<string, MagpieSubscriptionAccount[]>()
  for (const account of accounts) {
    const list = groups.get(account.agent) ?? []
    list.push(account)
    groups.set(account.agent, list)
  }
  return groups
}

function formatWindowReset(resetsAt: string | null): string | null {
  return resetsAt ? formatMagpieTimestamp(resetsAt) : null
}

export function MagpieAccountsCard({
  accounts,
  loading,
  error,
  busyKey,
  onSwitch,
  onRefresh
}: MagpieAccountsCardProps): React.JSX.Element {
  const t = useTranslate()
  const groups = accounts ? groupByAgent(accounts) : null
  const refreshing = busyKey === 'refresh'

  return (
    <SettingsGroup
      id={MAGPIE_ACCOUNTS_SECTION_ID}
      title={t('settings.magpie.accounts.title', 'Subscription accounts')}
      description={t(
        'settings.magpie.accounts.description',
        'Subscription sign-ins Magpie serves requests on, with their allowance windows.'
      )}
      action={
        <Button size="sm" variant="outline" disabled={refreshing} onClick={onRefresh}>
          {refreshing
            ? t('settings.magpie.accounts.refreshing', 'Refreshing...')
            : t('settings.magpie.accounts.refreshSignIns', 'Refresh sign-ins')}
        </Button>
      }
    >
      <div className="py-3 text-xs">
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : loading && !accounts ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.accounts.loading', 'Reading subscription accounts...')}
          </p>
        ) : !accounts || accounts.length === 0 ? (
          <p className="text-muted-foreground">
            {t(
              'settings.magpie.accounts.empty',
              'No subscription accounts yet. Sign in with `magpie accounts add <agent>`.'
            )}
          </p>
        ) : (
          <div className="space-y-4">
            {groups
              ? [...groups.entries()].map(([agent, list]) => {
                  const canSwitchNext = SWITCH_NEXT_AGENTS.has(agent) && list.length > 1
                  return (
                    <div key={agent} className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="secondary">{agent}</Badge>
                        <span className="text-muted-foreground">
                          {t('settings.magpie.accounts.count', '{{count}} accounts', {
                            count: list.length
                          })}
                        </span>
                        {canSwitchNext ? (
                          <Button
                            size="xs"
                            variant="ghost"
                            disabled={busyKey !== null}
                            onClick={() => onSwitch(agent, 'next')}
                          >
                            {busyKey === `switch:${agent}:next`
                              ? t('settings.magpie.accounts.switching', 'Switching...')
                              : t('settings.magpie.accounts.switchNext', 'Switch next')}
                          </Button>
                        ) : null}
                      </div>
                      <div className="divide-y divide-border/50 rounded-lg border border-border/60 bg-background/40 px-3">
                        {list.map((account) => {
                          const target = accountTarget(account.user)
                          const switchKey = `switch:${account.agent}:${target}`
                          return (
                            <div key={`${account.agent}:${account.user}`} className="py-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                  <span className="truncate font-medium">{account.user}</span>
                                  {account.plan ? (
                                    <Badge variant="outline">{account.plan}</Badge>
                                  ) : null}
                                  {account.active ? (
                                    <Badge variant="secondary">
                                      {t('settings.magpie.accounts.active', 'active')}
                                    </Badge>
                                  ) : null}
                                  {!account.on ? (
                                    <Badge variant="outline">
                                      {t('settings.magpie.accounts.off', 'off')}
                                    </Badge>
                                  ) : null}
                                </div>
                                {!account.active ? (
                                  <Button
                                    size="xs"
                                    variant="ghost"
                                    disabled={busyKey !== null}
                                    onClick={() => onSwitch(account.agent, target)}
                                  >
                                    {busyKey === switchKey
                                      ? t('settings.magpie.accounts.switching', 'Switching...')
                                      : t('settings.magpie.accounts.switch', 'Switch')}
                                  </Button>
                                ) : null}
                              </div>
                              {account.windows.length > 0 ? (
                                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                                  {account.windows.map((window) => {
                                    const reset = formatWindowReset(window.resetsAt)
                                    return (
                                      <span key={window.name} className="tabular-nums">
                                        {window.name}:{' '}
                                        {window.display ??
                                          (window.remaining !== null
                                            ? t(
                                                'settings.magpie.accounts.percentLeft',
                                                '{{percent}}% left',
                                                {
                                                  percent: Math.round(window.remaining)
                                                }
                                              )
                                            : '')}
                                        {reset
                                          ? ` · ${t('settings.magpie.accounts.resetsAt', 'resets {{time}}', { time: reset })}`
                                          : ''}
                                      </span>
                                    )
                                  })}
                                </div>
                              ) : null}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })
              : null}
          </div>
        )}
      </div>
    </SettingsGroup>
  )
}
