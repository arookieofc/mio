import { hasModernAutomationLaunchSetup } from '../../../../shared/automations/launch/automation-launch-setup'
import { automationCanonicalLaunchSetup } from '../../../../shared/automations/launch/automation-canonical-launch-setup'
import { AUTOMATION_LAUNCH_SETUP_RUNTIME_CAPABILITY } from '../../../../shared/automations/automation-runtime-capabilities'
import {
  parseMiodMigrationCatalogAbortResult,
  parseMiodMigrationCatalogState
} from '../../../../shared/miod-migration/miod-migration-catalog-state'

import type {
  MiodMigrationCatalogAbortResult,
  MiodMigrationCatalogState,
  MiodMigrationManifest
} from '../../../../shared/miod-migration/miod-migration-manifest'

import {
  findUnsupportedMigrationBlobKind,
  miodMigrationBlobKindUnsupportedBlocker
} from '../../../../shared/miod-migration/miod-migration-blob-transfer'

import type { MiodMigrationBlobDescriptor } from '../../../../shared/miod-migration/miod-migration-blob-transfer'
import { miodMigrationManifestBlobs } from '../../../../shared/miod-migration/miod-migration-automation-run-history'
import { parsePairingCode } from '../../../../shared/remote-runtime/pairing/pairing'
import { assertMiodMigrationRequestFits } from './miod-migration-request-budget'
import { hasExtraAgentArgs } from '../../../../shared/agent-launch/startup/automation-extra-agent-args'
import { requiredMiodMigrationSourceCapability } from '../../../../shared/miod-migration/miod-migration-source-kind'
import type { CatalogRequestOptions } from './miod-migration-request'
import { sendSupportedMigrationRequest } from './miod-migration-request'

type MiodCatalogMigrationOperation = 'abort' | 'commit' | 'stage' | 'state'

const METHOD_BY_OPERATION: Record<MiodCatalogMigrationOperation, string> = {
  abort: 'miod.migration.abortCatalog',
  commit: 'miod.migration.commitCatalog',
  stage: 'miod.migration.stageCatalog',
  state: 'miod.migration.catalogState'
}

export function stageRemoteMiodMigrationCatalog(
  pairingCode: string,
  manifest: MiodMigrationManifest,
  options: CatalogRequestOptions = {}
): Promise<MiodMigrationCatalogState> {
  return requestCatalogState(pairingCode, 'stage', manifest, options)
}

/** Expected blobs make the destination refuse incomplete commits. */
export async function commitRemoteMiodMigrationCatalog(
  pairingCode: string,
  manifest: MiodMigrationManifest,
  options: CatalogRequestOptions & {
    expectedBlobs?: readonly MiodMigrationBlobDescriptor[]
  } = {}
): Promise<MiodMigrationCatalogState> {
  const result = await request(pairingCode, 'commit', manifest, options, options.expectedBlobs)
  return parseMiodMigrationCatalogState(result, manifest)
}

export function readRemoteMiodMigrationCatalogState(
  pairingCode: string,
  manifest: MiodMigrationManifest,
  options: CatalogRequestOptions = {}
): Promise<MiodMigrationCatalogState> {
  return requestCatalogState(pairingCode, 'state', manifest, options)
}

export async function abortRemoteMiodMigrationCatalog(
  pairingCode: string,
  manifest: MiodMigrationManifest,
  options: CatalogRequestOptions = {}
): Promise<MiodMigrationCatalogAbortResult> {
  const result = await request(pairingCode, 'abort', manifest, options)
  const parsed = parseMiodMigrationCatalogAbortResult(result, manifest)
  // Older already-absent replies prove no durability, unlike real aborts.
  if (parsed.state === 'absent' && !parsed.aborted && parsed.durableAbsent !== true) {
    throw new Error('miod_migration_abort_durability_unverifiable:destination_update_required')
  }
  return parsed
}

async function requestCatalogState(
  pairingCode: string,
  operation: Exclude<MiodCatalogMigrationOperation, 'abort'>,
  manifest: MiodMigrationManifest,
  options: CatalogRequestOptions
): Promise<MiodMigrationCatalogState> {
  const result = await request(pairingCode, operation, manifest, options)
  return parseMiodMigrationCatalogState(result, manifest)
}

async function request(
  pairingCode: string,
  operation: MiodCatalogMigrationOperation,
  manifest: MiodMigrationManifest,
  options: CatalogRequestOptions,
  expectedBlobs: readonly MiodMigrationBlobDescriptor[] = []
): Promise<unknown> {
  const pairing = parsePairingCode(pairingCode)
  if (!pairing) {
    throw new Error('miod_migration_pairing_code_invalid')
  }
  // Preserve exact { manifest } wire shape for blob-free and SSH moves.
  const params = expectedBlobs.length > 0 ? { manifest, expectedBlobs } : { manifest }
  // Validation-size limits can exceed sealed-frame capacity; reject before the host closes the socket.
  assertMiodMigrationRequestFits(params)
  const imports = operation === 'stage' || operation === 'commit'
  const carriesExtraAgentArgs =
    imports &&
    (manifest.payload.dormantState?.automations ?? []).some((automation) =>
      hasExtraAgentArgs(automation.extraAgentArgs)
    )
  // An older host would drop the blob a manifest names and import without its rows.
  const requiredBlobs = imports
    ? [...expectedBlobs, ...miodMigrationManifestBlobs(manifest)]
    : expectedBlobs
  const response = await sendSupportedMigrationRequest(
    pairing,
    METHOD_BY_OPERATION[operation],
    params,
    options,
    carriesExtraAgentArgs,
    // Recheck source capabilities on every operation; older hosts may misparse non-SSH sources.
    requiredMiodMigrationSourceCapability(manifest.source),
    // Hosts without blob capability would strip expectedBlobs and commit unchecked.
    (capabilities) => {
      if (
        imports &&
        (manifest.payload.dormantState?.automations ?? []).some((automation) =>
          hasModernAutomationLaunchSetup(automationCanonicalLaunchSetup(automation))
        ) &&
        !capabilities.includes(AUTOMATION_LAUNCH_SETUP_RUNTIME_CAPABILITY)
      ) {
        throw new Error(
          'Update Mio on the destination host to keep automation agent launch settings.'
        )
      }
      const unsupported = findUnsupportedMigrationBlobKind(requiredBlobs, capabilities)
      if (unsupported) {
        throw new Error(miodMigrationBlobKindUnsupportedBlocker(unsupported))
      }
    }
  )
  if (!response.ok) {
    throw new Error(`miod_migration_${operation}_failed:${response.error.message}`)
  }
  return response.result
}
