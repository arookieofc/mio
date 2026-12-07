import { access } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { ClaudeEnvPatch } from './environment'

export type ClaudeRuntimePaths = {
  configDir: string
  configPath: string
  envPatch: ClaudeEnvPatch
}

export class ClaudeRuntimePathResolver {
  async getRuntimePaths(): Promise<ClaudeRuntimePaths> {
    const inheritedConfigDir = process.env.CLAUDE_CONFIG_DIR?.trim() || null
    // Resolve without creating directories: usage polling runs even when Claude is disabled.
    const configDir = inheritedConfigDir || join(homedir(), '.claude')

    return {
      configDir,
      configPath: await this.resolveConfigPath(configDir, inheritedConfigDir),
      envPatch: inheritedConfigDir ? { CLAUDE_CONFIG_DIR: configDir } : {}
    }
  }

  private async resolveConfigPath(
    configDir: string,
    inheritedConfigDir: string | null
  ): Promise<string> {
    const colocatedConfigPath = join(configDir, '.claude.json')
    if (
      inheritedConfigDir ||
      (await access(colocatedConfigPath).then(
        () => true,
        () => false
      ))
    ) {
      return colocatedConfigPath
    }
    return join(homedir(), '.claude.json')
  }
}
