import { describe, expect, it, vi } from 'vitest'
import {
  assertMagpieAgentName,
  assertMagpieEffortValue,
  assertMagpieModelName,
  disconnectMagpieAgent,
  listMagpieAgents,
  parseMagpieAgentsList,
  setMagpieAgentModel,
  type MagpieCliRunResult
} from './magpie-agents'

const LS_OUTPUT = [
  '  Claude Code       devin/swe-2-1  ·  effort high           ~\\.claude\\settings.json',
  '  Claude Desktop    provider magpie  ·  gateway —           ~\\AppData\\claude_desktop_config.json',
  '  Codex             devin/swe-2-1  ·  effort high           ~\\.codex\\config.toml',
  '  Antigravity CLI   Orchestrator (Neon)  ·  effort —        ~\\.gemini\\antigravity-cli\\settings.json',
  '  Antigravity       —  ·  effort —                          ~\\.antigravity\\settings.json',
  '  OpenCode          —  ·  small —  ·  effort —              ~\\.config\\opencode\\opencode.json',
  '  Pi                CLI not found                           ~\\.pi\\agent\\settings.json',
  '  Cursor CLI        default                                 ~\\.cursor\\cli-config.json',
  '  Zed               zed.dev/claude-sonnet-4-6               ~/zed/settings.json',
  '  VS Code           magpie/auto/deepseek-v4.1-flash-1017    ~\\AppData\\Roaming\\Code\\settings.json',
  '  Cindy             magpie cindy add  to add magpie         ~\\AppData\\Roaming\\Cindy',
  ''
].join('\n')

describe('parseMagpieAgentsList', () => {
  it('parses the magpie ls table into agent summaries', () => {
    const agents = parseMagpieAgentsList(LS_OUTPUT)
    const byName = new Map(agents.map((agent) => [agent.displayName, agent]))

    const claude = byName.get('Claude Code')
    expect(claude).toMatchObject({
      model: 'devin/swe-2-1',
      effort: 'high',
      configPath: '~\\.claude\\settings.json',
      connected: true
    })

    expect(byName.get('Claude Desktop')).toMatchObject({
      model: 'provider magpie',
      effort: null,
      connected: true
    })

    expect(byName.get('Antigravity CLI')).toMatchObject({
      model: 'Orchestrator (Neon)',
      effort: null,
      connected: true
    })

    expect(byName.get('Antigravity')).toMatchObject({ model: null, connected: false })
    expect(byName.get('Pi')).toMatchObject({ model: 'CLI not found', connected: false })
    expect(byName.get('Cursor CLI')).toMatchObject({ model: 'default', connected: false })
    expect(byName.get('Zed')).toMatchObject({
      model: 'zed.dev/claude-sonnet-4-6',
      connected: true,
      configPath: '~/zed/settings.json'
    })
    expect(byName.has('Cindy')).toBe(false)
  })

  it('handles posix config paths and missing effort segments', () => {
    const agents = parseMagpieAgentsList(
      '  Codex  openai/gpt-5  ~/.codex/config.toml\n  Pi  not detected  ~/.pi/agent/settings.json\n'
    )
    expect(agents[0]).toMatchObject({
      displayName: 'Codex',
      model: 'openai/gpt-5',
      effort: null,
      configPath: '~/.codex/config.toml',
      connected: true
    })
    expect(agents[1]).toMatchObject({ connected: false })
  })
})

describe('magpie agent argument validation', () => {
  it('accepts ids and display names, rejects unsafe agent values', () => {
    expect(assertMagpieAgentName('claude')).toBe('claude')
    expect(assertMagpieAgentName('Claude Desktop')).toBe('Claude Desktop')
    expect(assertMagpieAgentName('agy-cli')).toBe('agy-cli')
    expect(() => assertMagpieAgentName('-rf')).toThrow('Invalid agent name')
    expect(() => assertMagpieAgentName('--help')).toThrow('Invalid agent name')
    expect(() => assertMagpieAgentName('claude;rm -rf')).toThrow('Invalid agent name')
    expect(() => assertMagpieAgentName('claude$(x)')).toThrow('Invalid agent name')
    expect(() => assertMagpieAgentName('')).toThrow('Invalid agent name')
  })

  it('validates model and effort values', () => {
    expect(assertMagpieModelName('deepseek/deepseek-chat')).toBe('deepseek/deepseek-chat')
    expect(assertMagpieModelName('Orchestrator (Neon)')).toBe('Orchestrator (Neon)')
    expect(assertMagpieModelName('openrouter/meta/muse-ember-1.1:free')).toBe(
      'openrouter/meta/muse-ember-1.1:free'
    )
    expect(assertMagpieModelName('auto/deepseek-v4.1-flash-1017')).toBe(
      'auto/deepseek-v4.1-flash-1017'
    )
    expect(() => assertMagpieModelName('--model')).toThrow('Invalid model name')
    expect(() => assertMagpieModelName('a;b')).toThrow('Invalid model name')
    expect(assertMagpieEffortValue('HIGH')).toBe('high')
    expect(assertMagpieEffortValue('default')).toBe('default')
    expect(() => assertMagpieEffortValue('extreme')).toThrow('Invalid effort value')
  })
})

describe('magpie agent cli actions', () => {
  function runner(): {
    runImpl: (program: string, args: string[]) => Promise<MagpieCliRunResult>
    calls: string[][]
  } {
    const calls: string[][] = []
    const runImpl = vi.fn(async (_program: string, args: string[]) => {
      calls.push(args)
      if (args[0] === 'ls') {
        return { code: 0, stdout: LS_OUTPUT, stderr: '', timedOut: false }
      }
      return { code: 0, stdout: '', stderr: '', timedOut: false }
    })
    return { runImpl, calls }
  }

  it('lists agents through the cli', async () => {
    const { runImpl, calls } = runner()
    const agents = await listMagpieAgents({ binaryPath: '/bin/magpie', runImpl })
    expect(calls).toEqual([['ls']])
    expect(agents.length).toBeGreaterThan(5)
  })

  it('sets model then effort as pure argv arrays', async () => {
    const { runImpl, calls } = runner()
    await setMagpieAgentModel(
      { agent: 'Claude Code', model: 'deepseek/deepseek-chat', effort: 'high' },
      { binaryPath: '/bin/magpie', runImpl }
    )
    expect(calls).toEqual([
      ['Claude Code', 'deepseek/deepseek-chat'],
      ['Claude Code', 'effort', 'high']
    ])
  })

  it('supports resetting reasoning effort through the default keyword', async () => {
    const { runImpl, calls } = runner()
    await setMagpieAgentModel(
      { agent: 'codex', model: 'auto/deepseek-v4.1-flash-1017', effort: 'default' },
      { binaryPath: '/bin/magpie', runImpl }
    )
    expect(calls).toEqual([
      ['codex', 'auto/deepseek-v4.1-flash-1017'],
      ['codex', 'effort', 'default']
    ])
  })

  it('rejects unsafe input before spawning the cli', async () => {
    const { runImpl, calls } = runner()
    await expect(
      setMagpieAgentModel({ agent: '-x', model: 'ok' }, { binaryPath: '/bin/magpie', runImpl })
    ).rejects.toThrow('Invalid agent name')
    await expect(
      disconnectMagpieAgent('a;b', { binaryPath: '/bin/magpie', runImpl })
    ).rejects.toThrow('Invalid agent name')
    expect(calls).toEqual([])
  })

  it('disconnects with validated argv', async () => {
    const { runImpl, calls } = runner()
    await disconnectMagpieAgent('codex', { binaryPath: '/bin/magpie', runImpl })
    expect(calls).toEqual([['codex', 'disconnect']])
  })

  it('surfaces cli failure output', async () => {
    const runImpl = vi.fn(async () => ({
      code: 1,
      stdout: '',
      stderr: 'magpie: unknown agent "nope"',
      timedOut: false
    }))
    await expect(
      disconnectMagpieAgent('nope', { binaryPath: '/bin/magpie', runImpl })
    ).rejects.toThrow('unknown agent')
  })
})
