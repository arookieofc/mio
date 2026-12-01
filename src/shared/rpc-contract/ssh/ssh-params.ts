import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import {
  MAX_SSH_RELAY_GRACE_PERIOD_SECONDS,
  MIN_SSH_RELAY_GRACE_PERIOD_SECONDS,
  SSH_REMOTE_RUNTIMES
} from '../../remote-runtime/ssh/ssh-types'
import { OptionalString, requiredString } from '../rpc-param-primitives'

export const SshTarget = lazyZodSchema(() =>
  z.object({
    targetId: z.string().min(1)
  })
)

// Why `automatic`: a client's background connect must not lift the host's cancelled sign-in.
export const SshConnect = lazyZodSchema(() =>
  SshTarget.extend({
    automatic: z.boolean().optional()
  })
)

export const SshSubmitCredential = lazyZodSchema(() =>
  z.object({
    requestId: z.string().trim().min(1).max(200),
    // Do not trim: keyboard-interactive answers and passphrases may contain whitespace.
    value: z.string().max(65_536).nullable()
  })
)

const boundedText = (max: number) => z.string().trim().min(1).max(max)

// Reject unknown keys, including credentials and host-owned fences, so callers cannot believe secrets were saved.
// Ask for credentials when connecting.
export const SshEditableTargetInput = lazyZodSchema(() =>
  z
    .object({
      label: boundedText(200),
      configHost: boundedText(512).optional(),
      host: boundedText(512),
      port: z.number().int().min(1).max(65_535),
      username: z.string().trim().max(200),
      identityFile: boundedText(4096).optional(),
      identityAgent: boundedText(4096).optional(),
      identitiesOnly: z.boolean().optional(),
      gssapiAuthentication: z.boolean().optional(),
      proxyCommand: boundedText(4096).optional(),
      jumpHost: boundedText(1024).optional(),
      relayGracePeriodSeconds: z
        .number()
        .int()
        .min(0)
        .max(MAX_SSH_RELAY_GRACE_PERIOD_SECONDS)
        .refine(
          (value) => value === 0 || value >= MIN_SSH_RELAY_GRACE_PERIOD_SECONDS,
          `Terminal timeout must be 0 or at least ${MIN_SSH_RELAY_GRACE_PERIOD_SECONDS} seconds`
        )
        .optional(),
      systemSshConnectionReuse: z.boolean().optional(),
      systemSshProxyConnectionReuse: z.boolean().optional(),
      remoteRuntime: z.enum(SSH_REMOTE_RUNTIMES).optional(),
      allowRemoteCliControl: z.boolean().optional()
    })
    .strict()
)

export const SshTargetAdd = lazyZodSchema(() => z.object({ target: SshEditableTargetInput }))

/** Replaces the target's editable fields; an omitted optional field is cleared. */
export const SshTargetUpdate = lazyZodSchema(() =>
  SshTarget.extend({ target: SshEditableTargetInput })
)

// Why untrimmed: a remote folder name may legitimately end in a space.
export const SshBrowseDir = lazyZodSchema(() =>
  SshTarget.extend({
    dirPath: z.string().min(1).max(4096)
  })
)

export const RepoAddRemote = lazyZodSchema(() =>
  z.object({
    connectionId: requiredString('Missing SSH target'),
    remotePath: requiredString('Missing remote path'),
    displayName: OptionalString,
    kind: z.enum(['git', 'folder']).optional()
  })
)

// Why these bounds: relay-era app PTY ids (`ssh:<target>@@<relay id>`) stay well under
// 4k, matching the fork's bridge schemas for the same channels.
export const SshFileReadChunk = lazyZodSchema(() =>
  SshTarget.extend({
    filePath: z.string().min(1).max(4096),
    offset: z.number().int().nonnegative(),
    length: z
      .number()
      .int()
      .positive()
      .max(512 * 1024),
    expectedGeneration: z.number().int().positive().optional()
  })
)

export const SshConfigHostList = lazyZodSchema(() =>
  z.object({
    query: z.string().max(4096).optional(),
    refresh: z.boolean().optional()
  })
)

export const SshLegacyRelayPane = lazyZodSchema(() =>
  z.object({
    ptyId: boundedText(4096)
  })
)

export const SshLegacyRelayPaneDetach = lazyZodSchema(() =>
  SshLegacyRelayPane.extend({
    // Why optional: clients older than viewer-scoped detach omit it; those viewers cannot be released safely.
    acquisitionId: z.number().int().optional()
  })
)

export const SshLegacyRelayPaneWrite = lazyZodSchema(() =>
  SshLegacyRelayPane.extend({
    // Do not trim: terminal input may legitimately be whitespace.
    data: z.string().max(1_048_576)
  })
)

export const SshLegacyRelayPaneResize = lazyZodSchema(() =>
  SshLegacyRelayPane.extend({
    cols: z.number().int().positive().max(10_000),
    rows: z.number().int().positive().max(10_000)
  })
)

export const SshLegacyRelayPaneOutputPaused = lazyZodSchema(() =>
  SshLegacyRelayPane.extend({
    paused: z.boolean()
  })
)
