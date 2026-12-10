import { describe, expect, it, vi } from 'vitest'
import type { MagpieCliRunResult } from './magpie-cli-runner'
import {
  assertMagpieProfileName,
  deleteMagpieProfile,
  listMagpieProfiles,
  parseMagpieProfilesList,
  saveMagpieProfile,
  applyMagpieProfileSnapshot
} from './magpie-profiles'

const EMPTY_OUTPUT = 'no profiles yet · magpie save <name>\n'
const LIST_OUTPUT = [
  '✓ work  agy Orchestrator (Neon) · claude devin/swe-2-1 · codex devin/swe-2-1 · vscode magpie/auto/deepseek-v4.1-flash-1017 · + library: 1 server',
  '  cheap.dev  codex deepseek/deepseek-chat · + 3 more · + library: 2 servers',
  ''
].join('\n')

describe('parseMagpieProfilesList', () => {
  it('treats the empty-state output as no profiles', () => {
    expect(parseMagpieProfilesList(EMPTY_OUTPUT)).toEqual([])
  })

  it('parses profile rows into agent snapshots and library counts', () => {
    const profiles = parseMagpieProfilesList(LIST_OUTPUT)
    expect(profiles).toHaveLength(2)
    expect(profiles[0]).toMatchObject({
      name: 'work',
      libraryServers: 1,
      extraAgents: 0
    })
    expect(profiles[0]?.agents).toContainEqual({ agent: 'codex', model: 'devin/swe-2-1' })
    expect(profiles[1]).toMatchObject({ name: 'cheap.dev', extraAgents: 3, libraryServers: 2 })
  })

  it('strips ansi color sequences before parsing', () => {
    const colored = LIST_OUTPUT.replace('✓ work', '\u001b[32m✓\u001b[0m work')
    expect(parseMagpieProfilesList(colored)[0]?.name).toBe('work')
  })
})

describe('assertMagpieProfileName', () => {
  it('accepts bounded cli-safe names', () => {
    expect(assertMagpieProfileName('work')).toBe('work')
    expect(assertMagpieProfileName(' cheap.dev-2 ')).toBe('cheap.dev-2')
  })

  it('rejects empty, option-like, whitespace, path, or shell names', () => {
    for (const value of [
      '',
      '   ',
      '-rf',
      '--help',
      'two words',
      'a/b',
      'a\\b',
      'a;b',
      'a$(x)',
      'a'.repeat(65)
    ]) {
      expect(() => assertMagpieProfileName(value)).toThrow('Invalid profile name')
    }
  })
})

describe('magpie profile cli actions', () => {
  function runner(output = LIST_OUTPUT): {
    runImpl: (program: string, args: string[]) => Promise<MagpieCliRunResult>
    calls: string[][]
  } {
    const calls: string[][] = []
    const runImpl = vi.fn(async (_program: string, args: string[]) => {
      calls.push(args)
      return {
        code: 0,
        stdout: args[0] === 'profiles' ? output : '',
        stderr: '',
        timedOut: false
      }
    })
    return { runImpl, calls }
  }

  it('lists profiles through argv-only cli execution', async () => {
    const { runImpl, calls } = runner()
    const profiles = await listMagpieProfiles({ binaryPath: '/bin/magpie', runImpl })
    expect(calls).toEqual([['profiles']])
    expect(profiles).toHaveLength(2)
  })

  it('saves, uses, and deletes profiles with validated argv', async () => {
    const { runImpl, calls } = runner()
    const options = { binaryPath: '/bin/magpie', runImpl }
    await saveMagpieProfile('work', options)
    await applyMagpieProfileSnapshot('work', options)
    await deleteMagpieProfile('work', options)
    expect(calls).toEqual([
      ['save', 'work'],
      ['profiles'],
      ['use', 'work'],
      ['rm', 'work'],
      ['profiles']
    ])
  })

  it('rejects unsafe names before spawning the cli', async () => {
    const { runImpl, calls } = runner()
    await expect(
      saveMagpieProfile('bad;name', { binaryPath: '/bin/magpie', runImpl })
    ).rejects.toThrow('Invalid profile name')
    expect(calls).toEqual([])
  })
})
