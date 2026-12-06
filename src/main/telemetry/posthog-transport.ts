import type * as PostHogSdk from 'posthog-node'
import { getMainHttpClient } from '../network/http-client'
import type { ConsentState } from './consent'

export const POSTHOG_FLUSH_AT = 20
export const POSTHOG_FLUSH_INTERVAL_MS = 10_000

/** Reapply SDK opt-out each boot for disabled users. Keep pending-banner SDK enabled so the direct Turn Off capture can enqueue before optOut. */
export function shouldOptOutSdkAtInit(consent: ConsentState): boolean {
  return consent.effective === 'disabled'
}

// Load the SDK with the client; requiring it at startup costs ~58ms before any window (#35752).
function loadPostHogSdk(): typeof PostHogSdk {
  return require('posthog-node')
}

export function createPostHogClient(writeKey: string, consent: ConsentState): PostHogSdk.PostHog {
  const client = new (loadPostHogSdk().PostHog)(writeKey, {
    host: 'https://us.i.posthog.com',
    flushAt: POSTHOG_FLUSH_AT,
    flushInterval: POSTHOG_FLUSH_INTERVAL_MS,
    // Disable SDK GeoIP/IP enrichment to keep the wire inside the declared allow-list.
    disableGeoip: true,
    // Increase offline buffer from 1000 to 5000; overflow drops oldest events.
    maxQueueSize: 5000,
    // The SDK's default global fetch skips the desktop session's proxy; resolved per send.
    // Omit credentials so the desktop session never attaches its cookies to telemetry.
    fetch: (url, options) => getMainHttpClient().fetch(url, { ...options, credentials: 'omit' })
  })

  if (shouldOptOutSdkAtInit(consent)) {
    client.optOut()
  }
  return client
}
