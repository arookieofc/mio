import { access, constants as fsConstants, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { resolveCommandOnLocalPath } from '../ipc/command-path/command-path-resolver'

export const DEFAULT_MAGPIE_GATEWAY_PORT = 3425

const GATEWAY_HOST_PATTERN = /^[A-Za-z0-9.:-]+$/

export type MagpieDiscoveryOptions = {
  env?: NodeJS.ProcessEnv
  platform?: NodeJS.Platform
  homeDir?: string
  cwd?: string
}

export type MagpieGatewayFileInfo = {
  addr: string | null
  host: string | null
  port: number | null
  pid: number | null
  serves: string | null
  version: string | null
  started: string | null
}

export type MagpieGatewayTarget = {
  port: number
  baseUrl: string
  file: MagpieGatewayFileInfo | null
}

function readEnvValue(env: NodeJS.ProcessEnv, key: string): string | undefined {
  const direct = env[key]
  if (direct !== undefined) {
    return direct
  }
  const lower = key.toLowerCase()
  for (const [k, value] of Object.entries(env)) {
    if (k.toLowerCase() === lower) {
      return value
    }
  }
  return undefined
}

function resolveHomeDir(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  override?: string
): string {
  if (override && override.length > 0) {
    return override
  }
  if (platform === 'win32') {
    return readEnvValue(env, 'USERPROFILE') ?? readEnvValue(env, 'HOME') ?? homedir()
  }
  return readEnvValue(env, 'HOME') ?? homedir()
}

export function resolveMagpieSettingsPath(options: MagpieDiscoveryOptions = {}): string {
  const platform = options.platform ?? process.platform
  const env = options.env ?? process.env
  const home = resolveHomeDir(platform, env, options.homeDir)
  if (platform === 'win32') {
    return path.win32.join(home, '.config', 'magpie', 'settings.json')
  }
  const xdgConfigHome = readEnvValue(env, 'XDG_CONFIG_HOME')
  if (xdgConfigHome && xdgConfigHome.trim().length > 0) {
    return path.posix.join(xdgConfigHome.trim(), 'magpie', 'settings.json')
  }
  return path.posix.join(home, '.config', 'magpie', 'settings.json')
}

export async function readMagpieConfiguredPort(
  options: MagpieDiscoveryOptions = {}
): Promise<number> {
  const settingsPath = resolveMagpieSettingsPath(options)
  try {
    const raw = await readFile(settingsPath, 'utf8')
    const sanitized = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw
    const parsed: unknown = JSON.parse(sanitized)
    const port =
      parsed !== null && typeof parsed === 'object' && 'port' in parsed ? parsed.port : undefined
    if (typeof port === 'number' && Number.isInteger(port) && port >= 1 && port <= 65535) {
      return port
    }
  } catch {
    // Missing or unreadable settings.json falls back to Go Magpie's default port.
  }
  return DEFAULT_MAGPIE_GATEWAY_PORT
}

function parseGatewayAddr(addr: unknown): { host: string; port: number } | null {
  if (typeof addr !== 'string' || !GATEWAY_HOST_PATTERN.test(addr)) {
    return null
  }
  const separator = addr.lastIndexOf(':')
  if (separator <= 0 || separator === addr.length - 1) {
    return null
  }
  const host = addr.slice(0, separator)
  const port = Number(addr.slice(separator + 1))
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return null
  }
  return { host, port }
}

export async function readMagpieGatewayFile(
  options: MagpieDiscoveryOptions = {}
): Promise<MagpieGatewayFileInfo | null> {
  const gatewayPath = path.join(path.dirname(resolveMagpieSettingsPath(options)), 'gateway.json')
  let parsed: unknown
  try {
    const raw = await readFile(gatewayPath, 'utf8')
    const sanitized = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw
    parsed = JSON.parse(sanitized)
  } catch {
    return null
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: narrowed to non-null non-array object above.
  const record = parsed as Record<string, unknown>
  const addr = typeof record.addr === 'string' ? record.addr : null
  const split = parseGatewayAddr(addr)
  return {
    addr,
    host: split?.host ?? null,
    port: split?.port ?? null,
    pid:
      typeof record.pid === 'number' && Number.isInteger(record.pid) && record.pid > 0
        ? record.pid
        : null,
    serves: typeof record.serves === 'string' && record.serves.length > 0 ? record.serves : null,
    version:
      typeof record.version === 'string' && record.version.length > 0 ? record.version : null,
    started: typeof record.started === 'string' && record.started.length > 0 ? record.started : null
  }
}

export async function resolveMagpieGatewayTarget(
  options: MagpieDiscoveryOptions = {}
): Promise<MagpieGatewayTarget> {
  const file = await readMagpieGatewayFile(options)
  if (file?.host && file.port) {
    return {
      port: file.port,
      baseUrl: `http://${file.host}:${file.port}`,
      file
    }
  }
  const port = await readMagpieConfiguredPort(options)
  return {
    port,
    baseUrl: `http://127.0.0.1:${port}`,
    file
  }
}

async function isExecutableFile(
  candidatePath: string,
  platform: NodeJS.Platform
): Promise<boolean> {
  try {
    const info = await stat(candidatePath)
    if (!info.isFile()) {
      return false
    }
    if (platform !== 'win32') {
      await access(candidatePath, fsConstants.X_OK)
    }
    return true
  } catch {
    return false
  }
}

function getFallbackBinaryPaths(options: MagpieDiscoveryOptions): string[] {
  const platform = options.platform ?? process.platform
  const env = options.env ?? process.env
  const home = resolveHomeDir(platform, env, options.homeDir)
  if (platform === 'win32') {
    const localAppData = readEnvValue(env, 'LOCALAPPDATA') ?? path.join(home, 'AppData', 'Local')
    return [
      path.join(localAppData, 'Programs', 'magpie', 'magpie.com'),
      path.join(localAppData, 'Programs', 'magpie', 'magpie.exe')
    ]
  }
  const candidates = [
    path.join(home, '.local', 'bin', 'magpie'),
    path.join(home, 'bin', 'magpie'),
    '/opt/homebrew/bin/magpie',
    '/usr/local/bin/magpie'
  ]
  if (platform === 'darwin') {
    candidates.push('/Applications/Magpie.app/Contents/MacOS/magpie')
  }
  return candidates
}

export async function findMagpieBinary(
  options: MagpieDiscoveryOptions = {}
): Promise<string | null> {
  const platform = options.platform ?? process.platform
  const env = options.env ?? process.env
  const resolveOpts = { platform, env, cwd: options.cwd }

  if (platform === 'win32') {
    // Prefer the .com console wrapper on Windows so stdio stays attached when spawned headless.
    const comOnPath = await resolveCommandOnLocalPath('magpie.com', resolveOpts)
    if (comOnPath) {
      return comOnPath
    }
    const exeOnPath = await resolveCommandOnLocalPath('magpie.exe', resolveOpts)
    if (exeOnPath) {
      return exeOnPath
    }
  } else {
    const binOnPath = await resolveCommandOnLocalPath('magpie', resolveOpts)
    if (binOnPath) {
      return binOnPath
    }
  }

  for (const fallback of getFallbackBinaryPaths(options)) {
    if (await isExecutableFile(fallback, platform)) {
      return fallback
    }
  }
  return null
}
