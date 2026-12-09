export const HOST_OWNED_INTEGRATIONS = ['linear'] as const
export type HostOwnedIntegration = (typeof HOST_OWNED_INTEGRATIONS)[number]

export function hostAcceptsLinearAccountWrites(
  settings: Readonly<Record<string, unknown>>
): boolean {
  const writes = settings.hostSettingWrites
  return Array.isArray(writes) && writes.includes('linear')
}
