import type {
  MagpieAccountsResponse,
  MagpieAddProviderInput,
  MagpieGroupRuleAddInput,
  MagpieGroupsResponse,
  MagpiePresetsResponse,
  MagpieProviderTestResponse,
  MagpieProvidersResponse,
  MagpieRequestWindow,
  MagpieRequestsResponse,
  MagpieRoutingGroupDetail
} from '../../shared/magpie/magpie-types'
import { forgetMagpieAccount } from './magpie-accounts'
import { assertMagpieAgentName } from './magpie-agents'
import {
  addMagpieGroup,
  deleteMagpieGroup,
  getMagpieGroupDetail,
  restoreMagpieGroup,
  updateMagpieGroup
} from './magpie-group-mutations'
import {
  addMagpieGroupRule,
  deleteMagpieGroupRule,
  moveMagpieGroupRule
} from './magpie-group-rule-mutations'
import {
  addMagpieProvider,
  listMagpiePresets,
  removeMagpieProvider,
  setMagpieProviderEnabled,
  setMagpieProviderKey,
  testMagpieProvider
} from './magpie-provider-mutations'
import { listMagpieRequests } from './magpie-requests'
import { getMagpieAccounts, getMagpieGroups, getMagpieProviders } from './magpie-service'

export async function getMagpiePresets(): Promise<MagpiePresetsResponse> {
  const presets = await listMagpiePresets()
  return { presets }
}

export async function addMagpieProviderAndList(
  input: MagpieAddProviderInput
): Promise<MagpieProvidersResponse> {
  await addMagpieProvider(input)
  return getMagpieProviders()
}

export async function toggleMagpieProviderAndList(args: {
  id: string
  enabled: boolean
}): Promise<MagpieProvidersResponse> {
  await setMagpieProviderEnabled(args.id, args.enabled)
  return getMagpieProviders()
}

export async function updateMagpieProviderKeyAndList(args: {
  id: string
  apiKey: string
}): Promise<MagpieProvidersResponse> {
  await setMagpieProviderKey(args.id, args.apiKey)
  return getMagpieProviders()
}

export async function runMagpieProviderTest(id: string): Promise<MagpieProviderTestResponse> {
  return testMagpieProvider(id)
}

export async function removeMagpieProviderAndList(id: string): Promise<MagpieProvidersResponse> {
  await removeMagpieProvider(id)
  return getMagpieProviders()
}

export async function fetchMagpieGroupDetail(id: string): Promise<MagpieRoutingGroupDetail> {
  return getMagpieGroupDetail(id)
}

export async function addMagpieGroupAndList(args: {
  name: string
  models: string[]
  routing?: string
  stays?: string
}): Promise<MagpieGroupsResponse> {
  await addMagpieGroup(args)
  return getMagpieGroups()
}

export async function updateMagpieGroupAndList(args: {
  id: string
  name?: string
  models?: string[]
  routing?: string
  stays?: string
  note?: string
  pick?: string
}): Promise<MagpieGroupsResponse> {
  await updateMagpieGroup(args)
  return getMagpieGroups()
}

export async function deleteMagpieGroupAndList(id: string): Promise<MagpieGroupsResponse> {
  await deleteMagpieGroup(id)
  return getMagpieGroups()
}

export async function restoreMagpieGroupAndList(id: string): Promise<MagpieGroupsResponse> {
  await restoreMagpieGroup(id)
  return getMagpieGroups()
}

export async function addMagpieGroupRuleAndDetail(
  input: MagpieGroupRuleAddInput
): Promise<MagpieRoutingGroupDetail> {
  await addMagpieGroupRule(input)
  return getMagpieGroupDetail(input.groupId)
}

export async function deleteMagpieGroupRuleAndDetail(args: {
  groupId: string
  index: number
}): Promise<MagpieRoutingGroupDetail> {
  await deleteMagpieGroupRule(args.groupId, args.index)
  return getMagpieGroupDetail(args.groupId)
}

export async function moveMagpieGroupRuleAndDetail(args: {
  groupId: string
  from: number
  to: number
}): Promise<MagpieRoutingGroupDetail> {
  await moveMagpieGroupRule(args.groupId, args.from, args.to)
  return getMagpieGroupDetail(args.groupId)
}

export async function forgetMagpieAccountAndList(args: {
  agent: string
  target: string
}): Promise<MagpieAccountsResponse> {
  const agent = assertMagpieAgentName(args.agent)
  await forgetMagpieAccount(agent, args.target)
  return getMagpieAccounts()
}

export async function getMagpieRequests(params: {
  window?: MagpieRequestWindow
  limit?: number
  provider?: string
  account?: string
}): Promise<MagpieRequestsResponse> {
  return listMagpieRequests(params)
}
