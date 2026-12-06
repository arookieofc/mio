import { accessSync, constants, existsSync } from 'node:fs'
import { arch, platform } from 'node:os'
import { dirname, join } from 'node:path'
import {
  agentBrowserDependencyBinaryPath,
  miodAgentBrowserNativeName
} from '../../../shared/remote-runtime/miod-distribution/miod-agent-browser-name'

/** A slot carries only its own target's driver, so trying both libc names needs no libc probe. */
function hostLibcs(): ('glibc' | 'musl')[] {
  return platform() === 'linux' ? ['glibc', 'musl'] : ['glibc']
}

export function resolveMiodAgentBrowserBinary(): string | null {
  const candidates = hostLibcs().flatMap((libc) => [
    join(
      dirname(process.argv[1] ?? __filename),
      miodAgentBrowserNativeName(platform(), arch(), libc)
    ),
    // ast-grep-ignore: no-cwd-relative-helper-resolution -- dev-only fallback behind the argv-adjacent candidate; tracked for the app-root helper port (upstream #54378).
    join(process.cwd(), ...agentBrowserDependencyBinaryPath(platform(), arch(), libc))
  ])
  for (const candidate of candidates) {
    if (!existsSync(candidate)) {
      continue
    }
    try {
      accessSync(candidate, process.platform === 'win32' ? constants.F_OK : constants.X_OK)
      return candidate
    } catch {
      // Keep searching; a copied but non-executable binary is not a provider.
    }
  }
  return null
}
