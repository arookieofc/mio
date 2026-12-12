import type {
  MagpieAccountsResponse,
  MagpieGroupsResponse,
  MagpiePresetsResponse,
  MagpieProviderTestResponse,
  MagpieProvidersResponse,
  MagpieRequestsResponse,
  MagpieRoutingGroupDetail
} from '../../shared/magpie/magpie-types'
import { formatCount, formatCost } from './magpie-format'
import { formatMagpieGroups } from './magpie-format-extra'
import { formatMagpieAccounts, formatMagpieProviders } from './magpie-format-insights'

export function formatMagpiePresets(response: MagpiePresetsResponse): string {
  const header = `Presets: ${response.presets.length}`
  if (response.presets.length === 0) {
    return `${header}\nNo presets found.`
  }
  const rows = response.presets.map((preset) => {
    const flags = [
      preset.section,
      preset.added ? 'added' : preset.requiresKey ? 'key-required' : 'keyless'
    ]
    return `${preset.id}  ${preset.name}  ${flags.join('  ')}`
  })
  return [header, ...rows].join('\n')
}

export function formatMagpieProviderAdded(
  response: MagpieProvidersResponse,
  target: string
): string {
  return [`Added provider ${target}`, formatMagpieProviders(response)].join('\n')
}

export function formatMagpieProviderToggled(
  response: MagpieProvidersResponse,
  id: string,
  enabled: boolean
): string {
  return [
    `${enabled ? 'Enabled' : 'Disabled'} provider ${id}`,
    formatMagpieProviders(response)
  ].join('\n')
}

export function formatMagpieProviderKeyUpdated(
  response: MagpieProvidersResponse,
  id: string
): string {
  return [`Updated API key for ${id}`, formatMagpieProviders(response)].join('\n')
}

export function formatMagpieProviderTest(response: MagpieProviderTestResponse): string {
  return `Provider test ${response.id}: ${response.ok ? 'ok' : 'failed'}\n${response.output}`
}

export function formatMagpieProviderRemoved(response: MagpieProvidersResponse, id: string): string {
  return [`Removed provider ${id}`, formatMagpieProviders(response)].join('\n')
}

export function formatMagpieGroupDetail(detail: MagpieRoutingGroupDetail): string {
  const lines = [`${detail.name} (${detail.id})`]
  if (detail.note) {
    lines.push(`  Note: ${detail.note}`)
  }
  if (detail.strategy) {
    lines.push(`  Routing: ${detail.strategy}`)
  }
  if (detail.stays) {
    lines.push(`  Stays: ${detail.stays}`)
  }
  if (detail.classifier) {
    lines.push(`  Classifier: ${detail.classifier}`)
  }
  lines.push(`  Members: ${detail.members.length}`)
  for (const member of detail.members) {
    lines.push(`    ${member.id}${member.note ? ` (${member.note})` : ''}`)
  }
  lines.push(`  Rules: ${detail.rules.length}`)
  for (const rule of detail.rules) {
    lines.push(`    ${rule.index}. ${rule.summary}`)
  }
  return lines.join('\n')
}

export function formatMagpieGroupMutation(
  response: MagpieGroupsResponse,
  verb: string,
  target: string
): string {
  return [`${verb} ${target}`, formatMagpieGroups(response)].join('\n')
}

export function formatMagpieAccountForgotten(
  response: MagpieAccountsResponse,
  agent: string,
  target: string
): string {
  return [`Forgot ${agent} account ${target}`, formatMagpieAccounts(response)].join('\n')
}

export function formatMagpieRequests(response: MagpieRequestsResponse): string {
  const header = `Requests (${response.window}): ${response.requests.length}`
  if (response.requests.length === 0) {
    return `${header}\nNo requests recorded.`
  }
  const rows = response.requests.map((entry) => {
    const model =
      entry.requestedModel && entry.servedModel && entry.requestedModel !== entry.servedModel
        ? `${entry.requestedModel}->${entry.servedModel}`
        : (entry.servedModel ?? entry.model ?? entry.requestedModel ?? '-')
    const parts = [
      entry.time,
      entry.agent ?? '-',
      model,
      entry.status !== null ? `status=${entry.status}` : null,
      entry.durationMs !== null ? `${Math.round(entry.durationMs)}ms` : null,
      `tokens=${formatCount(entry.inputTokens)}/${formatCount(entry.outputTokens)}`,
      entry.costUsd !== null ? `cost=${formatCost(entry.costUsd)}` : null,
      entry.error && entry.errorMessage ? `err=${entry.errorMessage}` : null
    ].filter((part): part is string => part !== null)
    return parts.join('  ')
  })
  return [header, ...rows].join('\n')
}
