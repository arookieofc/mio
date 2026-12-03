import type { SshTarget, SshTargetOwner } from './ssh-types'

/** The runtime id phase-3 builds wrote into `owner` before the fence moved to `miodFence`. */
const LEGACY_MANAGED_MIOD_RUNTIME_ID_PREFIX = 'managed-miod:'

/** The managed Mio server this host serves, or null for a direct SSH host. */
export function getManagedMiodFenceEnvironmentId(
  target: Pick<SshTarget, 'miodFence'> | undefined
): string | null {
  return target?.miodFence?.environmentId || null
}

/** Every server id a managed-host claim names: its fence and any unfinished setup. */
export function getManagedMiodClaimEnvironmentIds(
  target: Pick<SshTarget, 'miodFence' | 'miodProvisioning'>
): string[] {
  return [target.miodFence?.environmentId, target.miodProvisioning?.requestId].filter(
    (id): id is string => id !== undefined
  )
}

/** Reads a legacy `owner` fence, only to migrate it to `miodFence` on load. */
export function getLegacyManagedMiodOwnerEnvironmentId(
  owner: SshTargetOwner | undefined
): string | null {
  if (!owner?.runtimeId.startsWith(LEGACY_MANAGED_MIOD_RUNTIME_ID_PREFIX)) {
    return null
  }
  return owner.runtimeId.slice(LEGACY_MANAGED_MIOD_RUNTIME_ID_PREFIX.length) || null
}

export function isEphemeralRuntimeSshOwner(owner: SshTargetOwner | undefined): boolean {
  return (
    owner?.type === 'on-demand-runtime' && getLegacyManagedMiodOwnerEnvironmentId(owner) === null
  )
}

/** Every VM a recipe makes shares its label, so the runtime id keeps their server names unique. */
export function managedMiodServerName(target: Pick<SshTarget, 'label' | 'owner'>): string {
  const runtimeId = isEphemeralRuntimeSshOwner(target.owner) ? target.owner?.runtimeId : undefined
  return runtimeId ? `${target.label} VM ${runtimeId.slice(-8)}` : target.label
}

/** Refusal for a new desktop automation on a host whose managed Mio server owns its automations. */
export function moveProjectToManagedHostFirst(host: string): string {
  return `Move this project to ${host} first.`
}
