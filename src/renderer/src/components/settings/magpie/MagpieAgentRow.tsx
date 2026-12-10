import { useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  MagpieAgentSummary,
  MagpieModelSummary
} from '../../../../../shared/magpie/magpie-types'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select'

function uniqueValues(values: (string | null | undefined)[]): string[] {
  const seen = new Set<string>()
  for (const value of values) {
    if (value && value.trim().length > 0) {
      seen.add(value)
    }
  }
  return [...seen]
}

type MagpieAgentRowProps = {
  agent: MagpieAgentSummary
  catalogModels: MagpieModelSummary[]
  busy: boolean
  onSetModel: (agent: string, model: string, effort?: string) => void
  onDisconnect: (agent: string) => void
}

export function MagpieAgentRow({
  agent,
  catalogModels,
  busy,
  onSetModel,
  onDisconnect
}: MagpieAgentRowProps): React.JSX.Element {
  const t = useTranslate()
  const catalogIds = useMemo(() => new Set(catalogModels.map((model) => model.id)), [catalogModels])
  const currentModel = agent.model && agent.model.trim().length > 0 ? agent.model : null
  const catalogModel = currentModel
    ? catalogModels.find((model) => model.id === currentModel)
    : undefined
  const effortOptions = useMemo(
    () => uniqueValues(['default', ...(catalogModel?.reasoningLevels ?? []), agent.effort]),
    [catalogModel?.reasoningLevels, agent.effort]
  )
  const effortValue =
    agent.effort && effortOptions.includes(agent.effort) ? agent.effort : 'default'
  const modelSelectValue = currentModel ?? undefined

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-xs font-medium">{agent.displayName}</span>
          {agent.connected ? (
            <Badge variant="default">{t('settings.magpie.agents.connected', 'Connected')}</Badge>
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
        {catalogModels.length > 0 ? (
          <Select
            disabled={busy}
            value={modelSelectValue}
            onValueChange={(model) => {
              if (model !== agent.model) {
                onSetModel(agent.agent, model)
              }
            }}
          >
            <SelectTrigger
              size="xs"
              className="w-44"
              aria-label={t('settings.magpie.agents.switchModel', 'Switch model...')}
            >
              <SelectValue
                placeholder={t('settings.magpie.agents.switchModel', 'Switch model...')}
              />
            </SelectTrigger>
            <SelectContent>
              {currentModel && !catalogIds.has(currentModel) ? (
                <SelectItem value={currentModel}>{currentModel}</SelectItem>
              ) : null}
              {catalogModels.map((model) => (
                <SelectItem key={model.id} value={model.id}>
                  {model.magpieLabel ?? model.displayName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <Select
          disabled={busy || !currentModel || effortOptions.length === 0}
          value={effortValue}
          onValueChange={(effort) => {
            if (currentModel && effort !== effortValue) {
              onSetModel(agent.agent, currentModel, effort)
            }
          }}
        >
          <SelectTrigger
            size="xs"
            className="w-28"
            aria-label={t('settings.magpie.agents.effortLabel', 'Reasoning effort')}
          >
            <SelectValue
              placeholder={t('settings.magpie.agents.effortLabel', 'Reasoning effort')}
            />
          </SelectTrigger>
          <SelectContent>
            {effortOptions.map((effort) => (
              <SelectItem key={effort} value={effort}>
                {effort === 'default'
                  ? t('settings.magpie.agents.effortDefault', 'Default effort')
                  : effort}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
}
