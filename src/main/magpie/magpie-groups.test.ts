import { describe, expect, it, vi } from 'vitest'
import type { MagpieCliRunResult } from './magpie-cli-runner'
import { listMagpieGroups, parseMagpieGroupsList, syncMagpieCatalog } from './magpie-groups'

const GROUPS_OUTPUT = [
  '  难题给强模型，简单的给便宜模型  group/smart-split              order · 3 rules no member ready  codexapis/gpt-6-astra (not served: codexapis is off) → opencode-go/deepseek-v4.1-flash (not served: OpenCode Go is off)',
  '  muse                            group/muse                     smart                            openrouter/meta/muse-ember-1.1:free · opencode-zen-free/muse-ember-1.1-free · deepaicode/muse-ember',
  '  GPT-6.2 Sol found               auto/gpt-6.2-sol               smart                            kimera/gpt-6.2-sol (not served: kimera is off) · baipiao/gpt-6.2-sol (not served: baipiao is off) · codex/gpt-6.2-sol',
  '  DeepSeek V4.1 Flash 1017 found  auto/deepseek-v4.1-flash-1017  smart                            mistral-vibe/deepseek-v4-1-flash-1017 · openkodo/deepseek-v4.1-flash-1017  ← VS Code',
  ''
].join('\n')

describe('parseMagpieGroupsList', () => {
  it('parses group ids, strategies, readiness, members, and active agents', () => {
    const groups = parseMagpieGroupsList(GROUPS_OUTPUT)
    expect(groups).toHaveLength(4)

    expect(groups[0]).toMatchObject({
      name: '难题给强模型，简单的给便宜模型',
      id: 'group/smart-split',
      strategy: 'order',
      rules: 3,
      readyMembers: 0,
      totalMembers: 2,
      activeAgents: []
    })
    expect(groups[0]?.members[0]).toMatchObject({
      id: 'codexapis/gpt-6-astra',
      available: false,
      note: 'not served: codexapis is off'
    })

    expect(groups[2]).toMatchObject({
      id: 'auto/gpt-6.2-sol',
      strategy: 'smart',
      rules: null,
      readyMembers: 1,
      totalMembers: 3
    })
    expect(groups[2]?.members[2]).toMatchObject({ id: 'codex/gpt-6.2-sol', available: true })

    expect(groups[3]).toMatchObject({
      id: 'auto/deepseek-v4.1-flash-1017',
      readyMembers: 2,
      activeAgents: ['VS Code']
    })
  })

  it('handles ansi sequences and ignores malformed rows', () => {
    const output = `\u001b[36m${GROUPS_OUTPUT}\u001b[0m\nnot a group row\n`
    const groups = parseMagpieGroupsList(output)
    expect(groups.map((group) => group.id)).toContain('group/muse')
    expect(groups).toHaveLength(4)
  })
})

describe('magpie groups cli actions', () => {
  function runner(): {
    runImpl: (program: string, args: string[]) => Promise<MagpieCliRunResult>
    calls: string[][]
  } {
    const calls: string[][] = []
    const runImpl = vi.fn(async (_program: string, args: string[]) => {
      calls.push(args)
      return {
        code: 0,
        stdout: args[0] === 'groups' ? GROUPS_OUTPUT : 'synced catalog',
        stderr: '',
        timedOut: false
      }
    })
    return { runImpl, calls }
  }

  it('lists groups through argv-only cli execution', async () => {
    const { runImpl, calls } = runner()
    const groups = await listMagpieGroups({ binaryPath: '/bin/magpie', runImpl })
    expect(calls).toEqual([['groups']])
    expect(groups).toHaveLength(4)
  })

  it('syncs the catalog and returns trimmed output', async () => {
    const { runImpl, calls } = runner()
    const output = await syncMagpieCatalog({ binaryPath: '/bin/magpie', runImpl })
    expect(calls).toEqual([['sync']])
    expect(output).toBe('synced catalog')
  })
})
