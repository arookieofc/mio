import type {
  MagpieAgentsResponse,
  MagpieGroupsResponse,
  MagpieProfileSummary,
  MagpieProfilesResponse,
  MagpieRoutingGroup,
  MagpieSyncResponse
} from '../../shared/magpie/magpie-types'
import { formatMagpieAgents } from './magpie-format'

export type MagpieProfileUseResponse = {
  profiles: MagpieProfilesResponse['profiles']
  agents: MagpieAgentsResponse['agents']
}

export function formatMagpieProfiles(response: MagpieProfilesResponse): string {
  const header = `Profiles: ${response.profiles.length}`
  if (response.profiles.length === 0) {
    return `${header}\nNo profiles saved.`
  }
  return [header, ...response.profiles.map(formatProfileRow)].join('\n')
}

function formatProfileRow(profile: MagpieProfileSummary): string {
  const details = [
    ...profile.agents.map((entry) => `${entry.agent}=${entry.model}`),
    ...(profile.extraAgents > 0 ? [`+${profile.extraAgents} more`] : []),
    ...(profile.libraryServers > 0 ? [`library ${profile.libraryServers}`] : [])
  ]
  const detail = details.length > 0 ? details.join('  ') : profile.summary
  return detail ? `${profile.name}  ${detail}` : profile.name
}

export function formatMagpieProfileSaved(response: MagpieProfilesResponse, name: string): string {
  return [`Saved profile ${name}`, formatMagpieProfiles(response)].join('\n')
}

export function formatMagpieProfileDeleted(response: MagpieProfilesResponse, name: string): string {
  return [`Deleted profile ${name}`, formatMagpieProfiles(response)].join('\n')
}

export function formatMagpieProfileUsed(response: MagpieProfileUseResponse, name: string): string {
  return [
    `Using profile ${name}`,
    formatMagpieProfiles({ profiles: response.profiles }),
    formatMagpieAgents({ agents: response.agents })
  ].join('\n')
}

export function formatMagpieGroups(response: MagpieGroupsResponse): string {
  const header = `Routing groups: ${response.groups.length}`
  if (response.groups.length === 0) {
    return `${header}\nNo routing groups.`
  }
  return [header, ...response.groups.map(formatGroupRow)].join('\n')
}

function formatGroupRow(group: MagpieRoutingGroup): string {
  const details = [
    group.id,
    ...(group.strategy ? [`strategy=${group.strategy}`] : []),
    ...(group.rules !== null ? [`rules=${group.rules}`] : []),
    `ready=${group.readyMembers}/${group.totalMembers}`,
    ...(group.activeAgents.length > 0 ? [`agents=${group.activeAgents.join(',')}`] : [])
  ]
  return [group.name, ...details].join('  ')
}

export function formatMagpieSync(response: MagpieSyncResponse): string {
  return response.output.length > 0 ? response.output : 'Magpie catalog synced.'
}
