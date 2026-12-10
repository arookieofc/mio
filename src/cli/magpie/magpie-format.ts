import type {
  MagpieModelsResponse,
  MagpieQuotaEntry,
  MagpieQuotasResponse,
  MagpieStatusSnapshot,
  MagpieUsageGroup,
  MagpieUsageSummary,
  MagpieWebControlPlaneInfo
} from '../../shared/magpie/magpie-types'

const NUMBER_FORMAT = new Intl.NumberFormat('en-US')

function formatCount(value: number): string {
  return NUMBER_FORMAT.format(value)
}

function formatCost(value: number): string {
  if (value === 0) {
    return '$0.00'
  }
  return value < 0.01 ? `$${value.toFixed(4)}` : `$${value.toFixed(2)}`
}

export function formatMagpieWeb(web: MagpieWebControlPlaneInfo): string {
  const lines = [web.running ? 'Web UI: running' : 'Web UI: stopped']
  if (web.url) {
    lines.push(`URL: ${web.url}`)
  }
  if (web.pid !== null) {
    lines.push(`PID: ${web.pid}`)
  }
  if (web.port !== null) {
    lines.push(`Port: ${web.port}`)
  }
  if (web.running) {
    lines.push(web.managedByMio ? 'Managed by Mio' : 'Not managed by Mio')
  }
  if (web.error) {
    lines.push(`Error: ${web.error}`)
  }
  return lines.join('\n')
}

export function formatMagpieStatus(status: MagpieStatusSnapshot): string {
  const gatewayDetails = [
    `port ${status.gateway.configuredPort}`,
    ...(status.gateway.version ? [`version ${status.gateway.version}`] : []),
    ...(status.gateway.error ? [`error: ${status.gateway.error}`] : [])
  ]
  return [
    `Gateway: ${status.gateway.reachable ? 'reachable' : 'unreachable'} at ${status.gateway.baseUrl} (${gatewayDetails.join(', ')})`,
    `CLI binary: ${status.binary.found && status.binary.path ? status.binary.path : 'not found'}`,
    ...formatMagpieWeb(status.web).split('\n')
  ].join('\n')
}

export function formatMagpieModels(response: MagpieModelsResponse, search?: string): string {
  const header = `Models at ${response.baseUrl}${search ? ` matching "${search}"` : ''}: ${response.models.length}`
  if (response.models.length === 0) {
    return `${header}\nNo models found.`
  }
  return [header, ...response.models.map(formatModelRow)].join('\n')
}

function formatModelRow(model: MagpieModelsResponse['models'][number]): string {
  const capabilities = [
    model.reasoning
      ? `reasoning${model.reasoningLevels.length > 0 ? `(${model.reasoningLevels.join(',')})` : ''}`
      : null,
    model.toolCall ? 'tools' : null,
    model.contextWindow !== null ? `context=${formatCount(model.contextWindow)}` : null,
    model.maxOutputTokens !== null ? `maxOutput=${formatCount(model.maxOutputTokens)}` : null,
    model.modalities.length > 0 ? `modalities=${model.modalities.join(',')}` : null
  ].filter((value): value is string => value !== null)
  return [
    model.id,
    ...(model.displayName && model.displayName !== model.id ? [model.displayName] : []),
    model.ownedBy ?? 'unknown',
    ...(capabilities.length > 0 ? [capabilities.join(' ')] : [])
  ].join('  ')
}

export function formatMagpieQuotas(response: MagpieQuotasResponse, provider?: string): string {
  const header = `${provider ? `Quotas for ${provider}` : 'Quotas'}: ${response.quotas.length}`
  if (response.quotas.length === 0) {
    return `${header}\nNo quotas reported.`
  }
  return [header, ...response.quotas.flatMap(formatQuotaEntry)].join('\n')
}

function formatQuotaEntry(entry: MagpieQuotaEntry): string[] {
  const details = [
    entry.kind,
    entry.plan ? `plan=${entry.plan}` : null,
    entry.balance ? `balance=${entry.balance}` : null,
    entry.user ? `user=${entry.user}` : null,
    entry.error ? `error: ${entry.error}` : null
  ].filter((value): value is string => value !== null)
  const lines = [[entry.provider, entry.name, ...details].join('  ')]
  for (const span of entry.windows) {
    const amount = span.unlimited
      ? 'unlimited'
      : (span.display ??
        `${formatCount(span.remaining)} remaining${span.limit !== null ? ` of ${formatCount(span.limit)}` : ''}`)
    lines.push(`  ${span.name}: ${amount}${span.resetsAt ? `, resets ${span.resetsAt}` : ''}`)
  }
  if (entry.until) {
    lines.push(`  until ${entry.until}`)
  }
  return lines
}

export function formatMagpieUsage(summary: MagpieUsageSummary): string {
  const lines = [
    `Usage ${summary.period}${summary.since ? ` since ${summary.since}` : ''}:`,
    `  Calls: ${formatCount(summary.calls)}  Errors: ${formatCount(summary.errors)}  Retries: ${formatCount(summary.retried)}  Canceled: ${formatCount(summary.canceled)}`,
    `  Tokens: input ${formatCount(summary.input)}  output ${formatCount(summary.output)}  cache read ${formatCount(summary.cacheRead)}  cache write ${formatCount(summary.cacheWrite)}  reasoning ${formatCount(summary.reasoning)}`,
    `  Estimated cost: ${formatCost(summary.cost)}${summary.unpriced > 0 ? ` (${formatCount(summary.unpriced)} unpriced calls)` : ''}`,
    `  Sessions: ${formatCount(summary.sessionCount)}`
  ]
  appendUsageGroups(lines, 'Models', summary.models)
  appendUsageGroups(lines, 'Agents', summary.agents)
  return lines.join('\n')
}

function appendUsageGroups(lines: string[], title: string, groups: MagpieUsageGroup[]): void {
  if (groups.length === 0) {
    return
  }
  lines.push(`  ${title}:`)
  for (const group of groups) {
    lines.push(
      `    ${group.id}  calls=${formatCount(group.calls)}  errors=${formatCount(group.errors)}  retried=${formatCount(group.retried)}  input=${formatCount(group.input)}  output=${formatCount(group.output)}  cost=${formatCost(group.cost)}`
    )
  }
}
