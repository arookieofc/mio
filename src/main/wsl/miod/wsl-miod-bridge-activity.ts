/**
 * The bridged loopback sockets a WSL host's listener carries (the desktop's own control and
 * request connections), read as a liveness watch so no extra wsl.exe bridge is held just to see
 * miod exit. The guest ending the last open socket means miod closed it or exited; anything it
 * means for certain is settled by the supervisor's verify.
 */
import type { RemoteCommandChannel } from '../../managed-server/install/remote-install-transport'

export type WslMiodBridgeChannelEvents = {
  opened(): void
  /** `byGuest` when the guest side ended before the desktop closed or ended its side. */
  ended(byGuest: boolean): void
}

/** Reports a bridge channel's lifetime; a close or stdin EOF from the desktop is not the guest's. */
export function observeWslMiodBridgeChannel(
  channel: RemoteCommandChannel,
  events: WslMiodBridgeChannelEvents
): RemoteCommandChannel {
  let closedLocally = false
  const close = channel.close.bind(channel)
  channel.close = () => {
    closedLocally = true
    close()
  }
  // Decided when the guest's output ends: by then the desktop may already be hanging up in turn.
  const guestFirst = (): boolean => !closedLocally && !channel.writableEnded
  let byGuest: boolean | null = null
  channel.once('end', () => {
    byGuest ??= guestFirst()
  })
  events.opened()
  channel.once('exit', () => events.ended(byGuest ?? guestFirst()))
  return channel
}
