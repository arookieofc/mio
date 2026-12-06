import * as z from 'zod'
import type { MioRuntimeRpcServer } from '../../runtime/rpc/server/runtime-rpc'
import type { MobileApi } from '../../../shared/desktop-api/api/mobile/mobile-api'
import { getPairingNetworkInterfaces } from '../../runtime/rpc/server/pairing/network/pairing-network-interfaces'
import { requestMobilePairingOffer } from '../../runtime/rpc/server/pairing/pairing-offer-requests'
import { MOBILE_PAIRING_OFFER_TTL_MS } from '../../runtime/rpc/server/pairing/pairing-offer-expiry'
import { encodeMobilePairingQr } from '../../runtime/rpc/server/pairing/mobile-pairing-qr'
import { isPairedMobileDevice } from '../../runtime/rpc/server/pairing/device-entry'
import {
  getWebSocketPort,
  inspectWindowsMobileFirewall,
  repairWindowsMobileFirewall
} from '../../runtime/rpc/server/pairing/network/windows-mobile-firewall'
import { PAIRING_ENDPOINT_MAX_CHARACTERS } from '../../../shared/remote-runtime/pairing/mobile-pairing-protocol-limits'

import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'

const requestSchema = lazyZodSchema(() => {
  const address = z.string().min(1).max(PAIRING_ENDPOINT_MAX_CHARACTERS).optional()
  return z.discriminatedUnion('action', [
    z.strictObject({ action: z.literal('interfaces') }),
    z.strictObject({
      action: z.literal('pair'),
      address,
      connectionMode: z.enum(['local-only', 'automatic']).optional(),
      rotate: z.boolean().optional()
    }),
    z.strictObject({ action: z.literal('devices') }),
    z.strictObject({ action: z.literal('revoke'), deviceId: z.string().min(1).max(128) }),
    z.strictObject({ action: z.literal('status') }),
    z.strictObject({ action: z.literal('firewall-status'), address }),
    z.strictObject({ action: z.literal('firewall-repair') })
  ])
})

type Request = z.infer<typeof requestSchema>

async function createMobileQr(
  rpc: MioRuntimeRpcServer,
  request: Extract<Request, { action: 'pair' }>
): ReturnType<MobileApi['getPairingQR']> {
  const offer = await requestMobilePairingOffer(rpc, {
    address: request.address,
    connectionMode: request.connectionMode ?? 'local-only',
    rotate: request.rotate,
    offerTtlMs: MOBILE_PAIRING_OFFER_TTL_MS
  })
  if (!offer.available) {
    return offer
  }
  const qr = await encodeMobilePairingQr(offer.pairingUrl)
  return {
    available: true,
    pairingUrl: offer.pairingUrl,
    qrDataUrl: qr.ok ? qr.qrDataUrl : null,
    qrSize: qr.ok ? qr.qrSize : null,
    ...(!qr.ok ? { qrError: qr.reason } : {}),
    deviceId: offer.deviceId,
    endpoint: offer.endpoint,
    connectionMode: offer.connectionMode,
    expiresAt: offer.offerExpiresAt
  }
}

async function handleRequest(rpc: MioRuntimeRpcServer, request: Request): Promise<unknown> {
  const firewallEnvironment = {
    platform: process.platform,
    isPackaged: process.env.MIO_TAURI_PACKAGED === '1',
    executablePath: process.execPath,
    systemRoot: process.env.SystemRoot
  }
  switch (request.action) {
    case 'interfaces':
      return { interfaces: await getPairingNetworkInterfaces(rpc.getNetworkExposureBindHost()) }
    case 'pair':
      return createMobileQr(rpc, request)
    case 'devices':
      return {
        devices: (rpc.getDeviceRegistry()?.listDevices() ?? [])
          .filter((device) => isPairedMobileDevice(device) && device.parentDeviceId === undefined)
          .map((device) => ({
            deviceId: device.deviceId,
            name: device.name,
            pairedAt: device.pairedAt,
            lastSeenAt: device.lastSeenAt,
            usesLegacyEncryption: device.legacyE2EEAuthAt !== undefined
          }))
      }
    case 'revoke':
      return { revoked: await rpc.revokeMobileDevice(request.deviceId) }
    case 'status': {
      const endpoint = rpc.getWebSocketEndpoint()
      return { ready: endpoint !== null, endpoint }
    }
    case 'firewall-status':
      return inspectWindowsMobileFirewall(
        getWebSocketPort(rpc.getWebSocketEndpoint()),
        request.address,
        firewallEnvironment
      )
    case 'firewall-repair':
      return repairWindowsMobileFirewall(
        getWebSocketPort(rpc.getWebSocketEndpoint()),
        firewallEnvironment
      )
  }
}

type PairingPipeFrame =
  | { type: 'mio_desktop_mobile_devices_changed' }
  | { type: 'mio_desktop_pairing_reply'; id: number; ok: false }
  | { type: 'mio_desktop_pairing_reply'; id: number; ok: true; value: unknown }

/** Pairing administration stays on the inherited desktop launcher pipe. */
export function installMiodDesktopMobilePairing(rpc: MioRuntimeRpcServer): () => void {
  const send = (frame: PairingPipeFrame): void => {
    if (process.connected) {
      process.send?.(frame, () => {})
    }
  }
  const receive = (message: unknown): void => {
    if (
      !message ||
      typeof message !== 'object' ||
      !('type' in message) ||
      message.type !== 'mio_desktop_pairing_request' ||
      !('id' in message) ||
      typeof message.id !== 'number' ||
      !Number.isSafeInteger(message.id) ||
      !('request' in message)
    ) {
      return
    }
    const reply = { type: 'mio_desktop_pairing_reply' as const, id: message.id }
    const request = requestSchema.safeParse(message.request)
    if (!request.success) {
      send({ ...reply, ok: false })
      return
    }
    void handleRequest(rpc, request.data).then(
      (value) => send({ ...reply, ok: true, value }),
      () => send({ ...reply, ok: false })
    )
  }
  process.on('message', receive)
  rpc.setOnPairedDevicesChanged(() => send({ type: 'mio_desktop_mobile_devices_changed' }))
  return () => {
    process.off('message', receive)
    rpc.setOnPairedDevicesChanged(null)
  }
}
