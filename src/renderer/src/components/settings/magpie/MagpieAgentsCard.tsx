import { useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  MagpieAgentSummary,
  MagpieModelSummary
} from '../../../../../shared/magpie/magpie-types'
import { Switch } from '../../ui/switch'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { MagpieAgentRow } from './MagpieAgentRow'

type MagpieAgentsCardProps = {
  agents: MagpieAgentSummary[] | null
  models: MagpieModelSummary[] | null
  loading: boolean
  error: string | null
  busyAgent: string | null
  onSetModel: (agent: string, model: string, effort?: string) => void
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
  const [connectedOnly, setConnectedOnly] = useState(false)

  const visibleAgents = useMemo(() => {
    if (!agents) {
      return []
    }
    return connectedOnly ? agents.filter((agent) => agent.connected) : agents
  }, [agents, connectedOnly])

  return (
    <SettingsGroup
      title={t('settings.magpie.agents.title', 'Agents')}
      description={t(
        'settings.magpie.agents.description',
        'Agents detected by Magpie, their current model and reasoning effort, and model routing through the gateway.'
      )}
      action={
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch
            size="compact"
            checked={connectedOnly}
            onCheckedChange={setConnectedOnly}
            aria-label={t('settings.magpie.agents.connectedOnly', 'Connected only')}
          />
          {t('settings.magpie.agents.connectedOnly', 'Connected only')}
        </label>
      }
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
        ) : visibleAgents.length === 0 ? (
          <p className="text-muted-foreground">
            {t(
              'settings.magpie.agents.noConnectedAgents',
              'No connected agents match this filter.'
            )}
          </p>
        ) : (
          <div className="divide-y divide-border/50">
            {visibleAgents.map((agent) => (
              <MagpieAgentRow
                key={agent.agent}
                agent={agent}
                catalogModels={models ?? []}
                busy={busyAgent === agent.agent}
                onSetModel={onSetModel}
                onDisconnect={onDisconnect}
              />
            ))}
          </div>
        )}
      </div>
    </SettingsGroup>
  )
}
