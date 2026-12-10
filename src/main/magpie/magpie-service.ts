import type {
  MagpieAgentsResponse,
  MagpieGatewayControlPlaneInfo,
  MagpieModelsResponse,
  MagpieQuotasResponse,
  MagpieStatusSnapshot,
  MagpieUsagePeriod,
  MagpieUsageSummary,
  MagpieWebControlPlaneInfo
} from '../../shared/magpie/magpie-types'
import { disconnectMagpieAgent, listMagpieAgents, setMagpieAgentModel } from './magpie-agents'
import { findMagpieBinary, resolveMagpieGatewayTarget } from './magpie-discovery'
import {
  fetchMagpieModels,
  fetchMagpieQuotas,
  fetchMagpieUsage,
  probeMagpieGateway
} from './magpie-gateway-client'
import {
  ensureManagedMagpieGateway,
  getManagedMagpieGatewayState,
  stopManagedMagpieGateway
} from './magpie-gateway-supervisor'
import {
  ensureManagedMagpieWeb,
  getManagedMagpieWebState,
  stopManagedMagpieWeb
} from './magpie-web-supervisor'

export async function getMagpieStatus(signal?: AbortSignal): Promise<MagpieStatusSnapshot> {
  const [binaryPath, target] = await Promise.all([findMagpieBinary(), resolveMagpieGatewayTarget()])
  const probe = await probeMagpieGateway(target.baseUrl, signal)
  const managedGateway = getManagedMagpieGatewayState()
  return {
    binary: {
      found: binaryPath !== null,
      path: binaryPath
    },
    gateway: {
      configuredPort: target.port,
      baseUrl: target.baseUrl,
      reachable: probe.reachable,
      version: probe.version,
      error: probe.error,
      managedByMio: probe.reachable && managedGateway.running,
      role: target.file?.serves ?? null,
      pid: target.file?.pid ?? null
    },
    web: getManagedMagpieWebState()
  }
}

export async function getMagpieModels(signal?: AbortSignal): Promise<MagpieModelsResponse> {
  const target = await resolveMagpieGatewayTarget()
  const models = await fetchMagpieModels(target.baseUrl, signal)
  return {
    baseUrl: target.baseUrl,
    models
  }
}

export async function getMagpieQuotas(signal?: AbortSignal): Promise<MagpieQuotasResponse> {
  const target = await resolveMagpieGatewayTarget()
  const quotas = await fetchMagpieQuotas(target.baseUrl, signal)
  return { quotas }
}

export async function getMagpieUsage(
  period: MagpieUsagePeriod = 'today',
  signal?: AbortSignal
): Promise<MagpieUsageSummary> {
  const target = await resolveMagpieGatewayTarget()
  return fetchMagpieUsage(target.baseUrl, period, signal)
}

export async function startMagpieWeb(): Promise<MagpieWebControlPlaneInfo> {
  return ensureManagedMagpieWeb()
}

export async function stopMagpieWeb(): Promise<MagpieWebControlPlaneInfo> {
  return stopManagedMagpieWeb()
}

export async function startMagpieGateway(): Promise<MagpieGatewayControlPlaneInfo> {
  return ensureManagedMagpieGateway()
}

export async function stopMagpieGateway(): Promise<MagpieGatewayControlPlaneInfo> {
  return stopManagedMagpieGateway()
}

export async function getMagpieAgents(): Promise<MagpieAgentsResponse> {
  const agents = await listMagpieAgents()
  return { agents }
}

export async function applyMagpieAgentModel(args: {
  agent: string
  model: string
  effort?: string
}): Promise<MagpieAgentsResponse> {
  await setMagpieAgentModel(args)
  return getMagpieAgents()
}

export async function removeMagpieAgentConnection(agent: string): Promise<MagpieAgentsResponse> {
  await disconnectMagpieAgent(agent)
  return getMagpieAgents()
}
