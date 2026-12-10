let listener: (environmentId: string) => void | Promise<void> = () => {}

export function notifyManagedMiodPairingRepaired(environmentId: string): void | Promise<void> {
  return listener(environmentId)
}
