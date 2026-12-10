import type { SavedPortForward } from '../ssh/ssh-types'

/** A paired server's forwards, restored when it reconnects. */
export type PairedServerSavedPortForwards = {
  /** Digest of the host key they were made for; another machine paired under the same entry restores none. */
  hostKeyFingerprint: string
  forwards: SavedPortForward[]
}
