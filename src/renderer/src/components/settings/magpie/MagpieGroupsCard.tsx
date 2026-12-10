import { useTranslate } from '@/i18n/use-translate'
import type { MagpieRoutingGroup } from '../../../../../shared/magpie/magpie-types'
import { Badge } from '../../ui/badge'
import { SettingsGroup } from '../section-layout/SettingsGroup'

type MagpieGroupsCardProps = {
  groups: MagpieRoutingGroup[] | null
  loading: boolean
  error: string | null
}

export function MagpieGroupsCard({
  groups,
  loading,
  error
}: MagpieGroupsCardProps): React.JSX.Element {
  const t = useTranslate()

  return (
    <SettingsGroup
      title={t('settings.magpie.groups.title', 'Routing groups')}
      description={t(
        'settings.magpie.groups.description',
        'Smart and ordered routing groups with member readiness reported by the Magpie CLI.'
      )}
      action={
        groups ? (
          <Badge variant="secondary">
            {t('settings.magpie.groups.count', '{{count}} groups', { count: groups.length })}
          </Badge>
        ) : undefined
      }
    >
      <div className="py-3 text-xs">
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : loading && !groups ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.groups.loading', 'Loading routing groups...')}
          </p>
        ) : !groups || groups.length === 0 ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.groups.empty', 'No routing groups reported by Magpie.')}
          </p>
        ) : (
          <div className="max-h-96 divide-y divide-border/50 overflow-y-auto scrollbar-sleek pr-1">
            {groups.map((group) => (
              <div key={group.id} className="space-y-1.5 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium">{group.name}</div>
                    <div className="truncate font-mono text-[11px] text-muted-foreground">
                      {group.id}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {group.strategy ? <Badge variant="default">{group.strategy}</Badge> : null}
                    {group.rules !== null ? (
                      <Badge variant="outline">
                        {t('settings.magpie.groups.rulesCount', '{{count}} rules', {
                          count: group.rules
                        })}
                      </Badge>
                    ) : null}
                    <Badge variant={group.readyMembers > 0 ? 'secondary' : 'outline'}>
                      {t('settings.magpie.groups.readiness', '{{ready}}/{{total}} ready', {
                        ready: group.readyMembers,
                        total: group.totalMembers
                      })}
                    </Badge>
                  </div>
                </div>
                {group.activeAgents.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-muted-foreground">
                      {t('settings.magpie.groups.activeAgents', 'Active:')}
                    </span>
                    {group.activeAgents.map((agent) => (
                      <Badge key={agent} variant="secondary">
                        {agent}
                      </Badge>
                    ))}
                  </div>
                ) : null}
                {group.members.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {group.members.map((member) => (
                      <span
                        key={`${group.id}:${member.id}`}
                        title={member.note ?? member.id}
                        className={
                          member.available
                            ? 'rounded border border-border/60 bg-background/50 px-1.5 py-0.5 font-mono text-[10px]'
                            : 'rounded border border-border/40 bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground line-through decoration-border'
                        }
                      >
                        {member.id}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </SettingsGroup>
  )
}
