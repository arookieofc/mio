import { useTranslate } from '@/i18n/use-translate'
import type {
  MagpieAgentSummary,
  MagpieModelSummary
} from '../../../../../shared/magpie/magpie-types'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select'
import { SettingsGroup } from '../section-layout/SettingsGroup'

type MagpieAgentsCardProps = {
  agents: MagpieAgentSummary[] | null
  models: MagpieModelSummary[] | null
  loading: boolean
  error: string | null
  busyAgent: string | null
  onSetModel: (agent: string, model: string) => void
  onDisconnect: (agent: string) => void
}

export function MagpieAgentsCard({
  agents,
  models,
  loading,
  error,
  busyAgent,
  onSetModel,
  onDisconnect
}: MagpieAgentsCardProps): React.JSX.Element {
  const t = useTranslate()

  return (
    <SettingsGroup
      title={t('settings.magpie.agents.title', 'Agents')}
      description={t(
        'settings.magpie.agents.description',
        'Agents detected by Magpie, their current model and reasoning effort, and model routing through the gateway.'
      )}
    >
      <div className="space-y-2 py-3 text-xs">
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : loading && !agents ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.agents.loading', 'Loading agents...')}
          </p>
        ) : !agents || agents.length === 0 ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.agents.empty', 'No agents detected by Magpie.')}
          </p>
        ) : (
          <div className="divide-y divide-border/50">
            {agents.map((agent) => {
              const busy = busyAgent === agent.agent
              return (
                <div
                  key={agent.agent}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-medium">{agent.displayName}</span>
                      {agent.connected ? (
                        <Badge variant="default">
                          {t('settings.magpie.agents.connected', 'Connected')}
                        </Badge>
                      ) : (
                        <Badge variant="secondary">
                          {t('settings.magpie.agents.notConnected', 'Not connected')}
                        </Badge>
                      )}
                      {agent.effort ? (
                        <Badge variant="outline">
                          {t('settings.magpie.agents.effortValue', 'effort {{effort}}', {
                            effort: agent.effort
                          })}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="truncate font-mono text-[11px] text-muted-foreground">
                      {agent.model ?? t('settings.magpie.agents.noModel', 'No model selected')}
                    </div>
                    {agent.configPath ? (
                      <div className="truncate font-mono text-[11px] text-muted-foreground/70">
                        {agent.configPath}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {models && models.length > 0 ? (
                      <Select
                        disabled={busy}
                        onValueChange={(model) => onSetModel(agent.agent, model)}
                      >
                        <SelectTrigger size="xs" className="w-44">
                          <SelectValue
                            placeholder={t('settings.magpie.agents.switchModel', 'Switch model...')}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {models.map((model) => (
                            <SelectItem key={model.id} value={model.id}>
                              {model.magpieLabel ?? model.displayName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy || !agent.connected}
                      onClick={() => onDisconnect(agent.agent)}
                    >
                      {busy
                        ? t('settings.magpie.agents.working', 'Working...')
                        : t('settings.magpie.agents.disconnect', 'Disconnect')}
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </SettingsGroup>
  )
}
