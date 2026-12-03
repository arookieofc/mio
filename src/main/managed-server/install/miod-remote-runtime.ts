import {
  MIOD_BUILD_TARGET_FILENAME,
  MIOD_LAUNCHER_FILENAME,
  MIOD_SERVER_ENTRY_FILENAME,
  MIOD_NODE_RUNTIME_DIR_PREFIX,
  MIOD_NODE_RUNTIME_MARKER_FILENAME,
  MIOD_NODE_RUNTIME_POSIX_EXECUTABLE,
  MIOD_RUNTIMES_DIRNAME,
  miodBunRuntimeFilename
} from '../../../shared/remote-runtime/miod-distribution/miod-artifacts'
import { assertPosixMiodHost } from './miod-remote-host-support'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { joinRemotePath, type RemoteHostPlatform } from '../../ssh/remote-host/ssh-remote-platform'

// Assign the long slot path once to reduce command size on the wire.
function assignMiodSlot(directory: string): string {
  return `miod_slot=${quotePosixShell(directory.replace(/\/+$/, ''))}; `
}

// Rollback must still accept legacy single-entry slots.
export function selectMiodSlotEntryCommand(host: RemoteHostPlatform, directory: string): string {
  assertPosixMiodHost(host)
  const server = `"$miod_slot"/${quotePosixShell(MIOD_SERVER_ENTRY_FILENAME)}`
  const launcher = `"$miod_slot"/${quotePosixShell(MIOD_LAUNCHER_FILENAME)}`
  return `${assignMiodSlot(directory)}if [ -f ${server} ]; then miod_entry=${server}; else miod_entry=${launcher}; fi`
}

/** Set $miod_runtime or exit 78; callers decide what an absent marker means. */
export function miodNodeSlotRuntimeCommand(host: RemoteHostPlatform, directory: string): string {
  assertPosixMiodHost(host)
  const nodeMarker = `"$miod_slot"/${quotePosixShell(MIOD_NODE_RUNTIME_MARKER_FILENAME)}`
  const nodeRuntimePrefix = `"\${miod_slot%/*}"/${quotePosixShell(
    `${MIOD_RUNTIMES_DIRNAME}/${MIOD_NODE_RUNTIME_DIR_PREFIX}`
  )}`
  const nodeExecutable = quotePosixShell(`/${MIOD_NODE_RUNTIME_POSIX_EXECUTABLE}`)
  return (
    `${assignMiodSlot(directory)}miod_node_sha=$(cat ${nodeMarker}) || exit 78; ` +
    // The digest becomes a path segment; reject non-SHA256 values.
    // Leading ( keeps the case pattern parseable inside command substitution.
    'case "$miod_node_sha" in ("" | *[!0-9a-f]*) exit 78;; esac; ' +
    '[ "${#miod_node_sha}" -eq 64 ] || exit 78; ' +
    `miod_runtime=${nodeRuntimePrefix}"$miod_node_sha"${nodeExecutable}; ` +
    '[ -x "$miod_runtime" ] || exit 78; '
  )
}

/** Keeps address space small under RLIMIT_AS: undici's WASM memory otherwise reserves 4-9 GiB (#37538).
 * Caps any WASM memory in miod at 64 MiB. Pinned Node only: older host Node rejects the flag. */
const MIOD_PINNED_NODE_FLAGS = '--disable-wasm-trap-handler --wasm-max-mem-pages=1024'

/** Also sets $miod_runtime_flags. Legacy host Node fallback must never hide an incomplete Node or Bun slot. */
export function selectMiodSlotRuntimeCommand(
  host: RemoteHostPlatform,
  directory: string,
  legacyNodePath: string
): string {
  assertPosixMiodHost(host)
  const nodeMarker = quotePosixShell(
    joinRemotePath(host, directory, MIOD_NODE_RUNTIME_MARKER_FILENAME)
  )
  const runtime = quotePosixShell(joinRemotePath(host, directory, miodBunRuntimeFilename(host.os)))
  const target = quotePosixShell(joinRemotePath(host, directory, MIOD_BUILD_TARGET_FILENAME))
  return (
    // One compound command: launch chains it with && after cd.
    `if [ -e ${nodeMarker} ]; then ${miodNodeSlotRuntimeCommand(host, directory)}` +
    `miod_runtime_flags=${quotePosixShell(MIOD_PINNED_NODE_FLAGS)}; ` +
    `elif [ -e ${target} ] || [ -e ${runtime} ]; then ` +
    `[ -x ${runtime} ] || exit 78; miod_runtime=${runtime}; miod_runtime_flags=; ` +
    `else miod_runtime=${quotePosixShell(legacyNodePath)}; miod_runtime_flags=; fi`
  )
}
