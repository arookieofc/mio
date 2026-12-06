// Always report available to prevent plaintext fallback; throw on seal/unseal when the key is unavailable.
import type { SecretStore } from '../../../shared/secure-storage/secret-store'
import { sweepStaleRecordStaging } from './miod-secret-key-record'
import {
  miodSecretStatePath,
  resolveState,
  type MiodSecretStorePrepareOptions,
  type StoreState
} from './miod-secret-key-resolution'
import { openMiodSecret, sealMiodSecret } from './miod-secret-sealing'
import { describeMiodHostKeyGap } from './miod-secret-protection-gap'

export type MiodSecretStore = SecretStore & {
  prepare(options: MiodSecretStorePrepareOptions): Promise<boolean>
}

export function createMiodSecretStore(
  log: (message: string) => void = (message) => console.warn(message)
): MiodSecretStore {
  let state: StoreState = { kind: 'pending' }
  const readyKey = (): Buffer => {
    if (state.kind === 'ready') {
      return state.key
    }
    throw new Error(
      state.kind === 'unavailable'
        ? state.message
        : 'miod_secret_store_not_prepared — the headless secret store has not loaded its key yet'
    )
  }
  return {
    isEncryptionAvailable: () => state.kind !== 'plaintext',
    encryptString: (plainText) => sealMiodSecret(readyKey(), plainText),
    decryptString: (cipher) => openMiodSecret(readyKey(), cipher),
    describeProtectionGap: () => {
      switch (state.kind) {
        case 'ready':
          return state.gap
        case 'unavailable':
          return state.message
        case 'plaintext':
          return state.reason
        case 'pending':
          return "Mio's headless server has not loaded its credential key yet."
      }
    },
    describeSealing: () => {
      switch (state.kind) {
        case 'ready':
          return { kind: 'host-key', warning: state.gap ?? describeMiodHostKeyGap(false) }
        case 'unavailable':
          return { kind: 'none', reason: state.message }
        case 'plaintext':
          return { kind: 'none', reason: state.reason }
        case 'pending':
          return {
            kind: 'none',
            reason: "Mio's headless server has not loaded its credential key yet."
          }
      }
    },
    async prepare(next) {
      await sweepStaleRecordStaging(miodSecretStatePath(next))
      state = await resolveState(next, log)
      return state.kind === 'ready'
    }
  }
}
