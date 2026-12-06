import { join } from 'node:path'
import { prepareMiodSecretStore } from '../host-runtime/miod-host-adapters'

export async function prepareMiodSecretStoreAndMigrate(userDataPath: string): Promise<void> {
  const { getSecretStore } = await import('../../../shared/secure-storage/secret-store')
  const { reportSecretProtectionGap } = await import('../../host/secret-protection-report')
  const { migratePlaintextCredentials, miodCredentialRoot } =
    await import('./miod-plaintext-credential-migration')
  // Why the credential root, not userData: a disposable MIO_USER_DATA would take the key with it.
  if (await prepareMiodSecretStore(miodCredentialRoot(), userDataPath)) {
    await migratePlaintextCredentials(getSecretStore())
  }
  await reportSecretProtectionGap({ dataFile: join(userDataPath, 'mio-data.json') })
}
