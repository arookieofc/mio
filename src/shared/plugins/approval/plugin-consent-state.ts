/**
 * Consent + enablement state derivation. Consent is recorded against the
 * (qualified plugin key → consent fingerprint) pair, never the bare id. The
 * fingerprint covers capabilities and the execution profile, so
 * crossing either trust boundary requires approval before plugin code runs.
 */

export type PluginActivationState = 'approved' | 'pending' | 'disabled'

export type PluginConsentLists = {
  /** Qualified key → consent fingerprint. */
  pluginConsents: Readonly<Record<string, string>>
  disabledPlugins: readonly string[]
  requiredPlugins?: readonly string[]
}

export function getPluginActivationState(
  qualifiedKey: string,
  currentConsentFingerprint: string,
  lists: PluginConsentLists,
  honorTeamRequirement = true
): PluginActivationState {
  const approved = lists.pluginConsents[qualifiedKey] === currentConsentFingerprint
  if (
    lists.disabledPlugins.includes(qualifiedKey) &&
    (!approved || !honorTeamRequirement || !lists.requiredPlugins?.includes(qualifiedKey))
  ) {
    return 'disabled'
  }
  return approved ? 'approved' : 'pending'
}

/** Prior consent with changed capabilities needs reapproval rather than first-install prompting. */
export function needsReconsent(
  qualifiedKey: string,
  currentConsentFingerprint: string,
  lists: PluginConsentLists
): boolean {
  const recorded = lists.pluginConsents[qualifiedKey]
  return recorded !== undefined && recorded !== currentConsentFingerprint
}

export function normalizePluginIdList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  return [
    ...new Set(
      value.filter(
        (entry): entry is string =>
          typeof entry === 'string' && entry.length > 0 && entry.length <= 32 * 1024
      )
    )
  ]
}
