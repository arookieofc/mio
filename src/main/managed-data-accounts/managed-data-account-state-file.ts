// Disk state of the managed data accounts: the accounts.json schema and its secure write.
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { writeSecureFile } from '../../shared/secure-storage/secure-file'
import type { ManagedDataAccountsState } from '../../shared/agent-accounts/managed-account-types'
export const managedDataAccountsStateSchema = lazyZodSchema(() =>
  z.object({
    accounts: z
      .array(
        z.object({
          id: z.uuid(),
          label: z.string().min(1).max(120),
          integrations: z.array(z.string()).max(64),
          createdAt: z.number()
        })
      )
      .max(64),
    activeAccountId: z.uuid().nullable()
  })
)

export function isMissingManagedDataAccountPathError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === 'ENOENT' || error.code === 'ENOTDIR')
  )
}

export function writeManagedDataAccountsState(
  path: string,
  state: ManagedDataAccountsState
): ManagedDataAccountsState {
  const checked = managedDataAccountsStateSchema.parse(state)
  if (!writeSecureFile(path, JSON.stringify(checked), { durable: true })) {
    throw new Error('Could not restrict account metadata permissions.')
  }
  return checked
}
