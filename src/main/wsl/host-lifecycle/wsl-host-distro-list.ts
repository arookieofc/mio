import type { WslHostDistro } from '../../../shared/remote-runtime/wsl-hosts/wsl-host-types'

export type WslHostDistroCandidate = Omit<WslHostDistro, 'environmentId'> & { id: string }
