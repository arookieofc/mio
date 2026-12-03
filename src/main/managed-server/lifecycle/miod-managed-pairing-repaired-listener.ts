let listener: (environmentId: string) => void | Promise<void> = () => {}

export function setManagedMiodPairingRepairedListener(
  next: (environmentId: string) => void | Promise<void>
): void {
  listener = next
}

export function notifyManagedMiodPairingRepaired(environmentId: string): void | Promise<void> {
  return listener(environmentId)
}
