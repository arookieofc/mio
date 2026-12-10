import { link, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { resolveWindowsAgentNiubashEnv } from './windows-agent-niubash-env'

it.runIf(process.platform === 'win32')(
  'uses only the installed Niubash alias and preserves explicit Windows env overrides',
  async () => {
    const install = await mkdtemp(join(tmpdir(), 'mio-niubash-'))
    try {
      const bin = join(install, 'winuxcmd', 'usr', 'bin')
      const niu = join(install, 'niu.exe')
      const bash = join(bin, 'bash.exe')
      const path = `"${install}";C:\\Other Tools`
      const env = { pAtH: path }
      await mkdir(bin, { recursive: true })
      await writeFile(niu, 'niu')
      await writeFile(join(install, 'bash.exe'), 'unrelated Bash')
      expect(await resolveWindowsAgentNiubashEnv('claude', env)).toBeUndefined()

      await link(niu, bash)
      expect(await resolveWindowsAgentNiubashEnv('claude', env)).toEqual({
        CLAUDE_CODE_GIT_BASH_PATH: bash,
        CLAUDE_CODE_SHELL: bash,
        CLAUDE_CODE_USE_POWERSHELL_TOOL: '0'
      })
      expect(
        await resolveWindowsAgentNiubashEnv('claude', { ...env, claude_code_shell: 'custom' })
      ).toBeUndefined()
      expect(await resolveWindowsAgentNiubashEnv('opencode', { ...env, SHELL: niu })).toEqual({
        SHELL: bash
      })
      expect(await resolveWindowsAgentNiubashEnv('mistral-vibe', env)).toEqual({
        PATH: `${bin};${path}`
      })
      expect(
        await resolveWindowsAgentNiubashEnv('mistral-vibe', env, { Path: path })
      ).toBeUndefined()
    } finally {
      await rm(install, { recursive: true, force: true })
    }
  }
)
