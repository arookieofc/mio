// Imported first by miod's entries (esbuild runs it first); the built Electron main and daemon drop
// the same keys from their banner (config/build-plugins/inherited-mio-identity-banner.ts).
import { dropInheritedMioIdentityEnv } from './inherited-mio-identity-env'

dropInheritedMioIdentityEnv()
