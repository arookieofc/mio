export type MiodTunnelTransport = 'tcp_forward' | 'stdio_bridge'

const transports = new Map<string, MiodTunnelTransport>()

export function rememberMiodTunnelTransport(
  targetId: string,
  transport: MiodTunnelTransport
): void {
  transports.set(targetId, transport)
}

export function knownMiodTunnelTransport(targetId: string): MiodTunnelTransport | null {
  return transports.get(targetId) ?? null
}
