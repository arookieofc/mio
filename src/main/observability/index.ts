// Keep diagnostics isolated from product telemetry, including duplicated CI detection.
// DNT/MIO_TELEMETRY_DISABLED disable uploads but retain local logs;
// MIO_DIAGNOSTICS_DISABLED and CI disable both.

import { createLocalFileSink, type LocalFileSink } from './local-file-sink'
import { getTraceFilePath } from './logs-directory'
import { setActiveSink, startSpan } from './tracer'
import { setSecurePathHardeningReporter } from '../../shared/secure-storage/secure-path-hardening-report'
import { withTimeout } from '../../shared/concurrency/promise-timeout-fallback'

const CI_ENV_VARS = [
  'CI',
  'GITHUB_ACTIONS',
  'GITLAB_CI',
  'CIRCLECI',
  'TRAVIS',
  'BUILDKITE',
  'JENKINS_URL',
  'TEAMCITY_VERSION'
] as const

export type ObservabilityConsent = {
  readonly localFileEnabled: boolean
  readonly bundleEnabled: boolean
  readonly disabledReason?:
    | 'do_not_track'
    | 'mio_telemetry_disabled'
    | 'mio_diagnostics_disabled'
    | 'ci'
}

function envOn(name: string): boolean {
  const v = process.env[name]
  if (!v) {
    return false
  }
  const norm = v.trim().toLowerCase()
  return norm === '1' || norm === 'true'
}

function inCI(): boolean {
  return CI_ENV_VARS.some((v) => process.env[v] !== undefined && process.env[v] !== '')
}

export function resolveObservabilityConsent(): ObservabilityConsent {
  const dnt = envOn('DO_NOT_TRACK')
  const mioDisabled = envOn('MIO_TELEMETRY_DISABLED')
  const diagnosticsDisabled = envOn('MIO_DIAGNOSTICS_DISABLED')
  const ci = inCI()

  if (ci) {
    return {
      localFileEnabled: false,
      bundleEnabled: false,
      disabledReason: 'ci'
    }
  }
  if (diagnosticsDisabled) {
    return {
      localFileEnabled: false,
      bundleEnabled: false,
      disabledReason: 'mio_diagnostics_disabled'
    }
  }
  if (dnt || mioDisabled) {
    // DNT gates network traffic; local files remain on this machine.
    return {
      localFileEnabled: true,
      bundleEnabled: false,
      disabledReason: dnt ? 'do_not_track' : 'mio_telemetry_disabled'
    }
  }

  return {
    localFileEnabled: true,
    bundleEnabled: true
  }
}

export { getTraceFilePath } from './logs-directory'

const SHUTDOWN_FLUSH_TIMEOUT_MS = 500

let sink: LocalFileSink | null = null

function installLocalSink(filePath: string): void {
  try {
    const localSink = createLocalFileSink({ filePath })
    sink = localSink
    setActiveSink(localSink)
  } catch (error) {
    // Optional diagnostics must not prevent app or host startup.
    console.warn(`[observability] tracing is off: cannot open ${filePath}`, error)
  }
}

/** Override for another process’s trace; desktop traces remain the bundle default. */
export function initObservability(options?: { traceFilePath?: string }): ObservabilityConsent {
  const c = resolveObservabilityConsent()
  if (!c.localFileEnabled) {
    return c
  }
  installLocalSink(options?.traceFilePath ?? getTraceFilePath())
  installSecurePathHardeningReporter()
  return c
}

// Windows GUI builds have no console, so trace ACL hardening failures here.
// Record recovery too, so diagnostics show both entering and leaving degraded state.
function installSecurePathHardeningReporter(): void {
  setSecurePathHardeningReporter((entry) => {
    const span = startSpan('secure-path.windows-acl', {
      attributes: { targetPath: entry.targetPath, stage: entry.stage, detail: entry.detail }
    })
    if (entry.stage === 'recovered') {
      span.end()
      console.info('[secure-path.windows-acl] path hardening recovered', entry)
      return
    }
    span.fail(entry.detail)
    console.warn('[secure-path.windows-acl] failed to restrict path', entry)
  })
}

/** For exits that bypass shutdown. */
export function closeObservabilityOnExit(): void {
  sink?.close()
}

export async function shutdownObservability(): Promise<void> {
  setSecurePathHardeningReporter(null)
  // Stop new tracer writes before closing and flushing the sink.
  setActiveSink(null)
  if (sink) {
    // Keep an orderly quit's in-flight batch; a stalled disk costs quit this long, never a hang.
    await withTimeout(sink.flushAsync(), SHUTDOWN_FLUSH_TIMEOUT_MS, undefined)
    sink?.close()
    sink = null
  }
}
