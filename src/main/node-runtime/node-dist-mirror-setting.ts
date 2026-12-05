import { resolveNodeDistMirror } from '../../shared/node-runtime/node-dist-mirror'

let readMirrorSetting: (() => string | undefined) | null = null

export function configuredNodeDistMirror(
  env: Record<string, string | undefined> = process.env
): string | null {
  return resolveNodeDistMirror(readMirrorSetting?.(), env)
}
