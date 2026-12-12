import { describe, expect, it, vi } from 'vitest'
import type { MagpieCliRunResult } from './magpie-cli-runner'
import { listMagpieGroupsWithHidden, parseMagpieHiddenGroupIds } from './magpie-groups'
import {
  addMagpieGroup,
  deleteMagpieGroup,
  getMagpieGroupDetail,
  parseMagpieGroupDetail,
  restoreMagpieGroup,
  updateMagpieGroup
} from './magpie-group-mutations'
import {
  addMagpieGroupRule,
  deleteMagpieGroupRule,
  moveMagpieGroupRule
} from './magpie-group-rule-mutations'

const GROUPS_WITH_HIDDEN = [
  '  My Split  group/my-split  order · stays session · 1 rule  demo/m1 → demo/m2',
  '  For work',
  '',
  '  removed: auto-glm-5-3, auto-glm-5-3-flash, auto-deepseek-v4-1-flash · magpie group restore <id> brings one back',
  ''
].join('\n')

const GROUP_DETAIL_OUTPUT = [
  '  My Split  group/my-split',
  '  note      For work',
  '  routing   order',
  '  stays     session',
  '  models    1 demo/m1  Demo · m1',
  '            2 demo/m2  not served: Demo is off now, skipped',
  '  rules     1 tokens ≥ 100000 · images · effort ≥ high · agent claude|codex · compacting → demo/m2',
  '            2 intent "quick check" → demo/m1',
  '  classifier opencode-go/deepseek-v4.1-flash  tells which intent a message is',
  ''
].join('\n')

function createMockRunner(stdout = '') {
  const calls: string[][] = []
  const runImpl = vi.fn(async (_program: string, args: string[]): Promise<MagpieCliRunResult> => {
    calls.push(args)
    return { code: 0, stdout, stderr: '', timedOut: false }
  })
  return { calls, runImpl }
}

describe('parseMagpieHiddenGroupIds and parseMagpieGroupDetail', () => {
  it('parses hidden auto-group ids from magpie groups output', () => {
    expect(parseMagpieHiddenGroupIds(GROUPS_WITH_HIDDEN)).toEqual([
      'auto-glm-5-3',
      'auto-glm-5-3-flash',
      'auto-deepseek-v4-1-flash'
    ])
  })

  it('returns both visible groups and hiddenGroupIds', async () => {
    const { runImpl } = createMockRunner(GROUPS_WITH_HIDDEN)
    const res = await listMagpieGroupsWithHidden({ binaryPath: '/bin/magpie', runImpl })
    expect(res.groups).toHaveLength(1)
    expect(res.groups[0]?.id).toBe('group/my-split')
    expect(res.hiddenGroupIds).toEqual([
      'auto-glm-5-3',
      'auto-glm-5-3-flash',
      'auto-deepseek-v4-1-flash'
    ])
  })

  it('parses full group detail including note, members, rules, and classifier', () => {
    const detail = parseMagpieGroupDetail(`\u001b[32m${GROUP_DETAIL_OUTPUT}\u001b[0m`)
    expect(detail).toEqual({
      name: 'My Split',
      id: 'group/my-split',
      strategy: 'order',
      stays: 'session',
      note: 'For work',
      classifier: 'opencode-go/deepseek-v4.1-flash',
      members: [
        { id: 'demo/m1', note: 'Demo · m1', available: true },
        { id: 'demo/m2', note: 'not served: Demo is off now, skipped', available: false }
      ],
      rules: [
        {
          index: 1,
          summary:
            'tokens ≥ 100000 · images · effort ≥ high · agent claude|codex · compacting → demo/m2'
        },
        { index: 2, summary: 'intent "quick check" → demo/m1' }
      ]
    })
  })
})

describe('magpie group & rule mutations', () => {
  it('executes group detail, add, update, delete, and restore with argv-only execution', async () => {
    const { calls, runImpl } = createMockRunner(GROUP_DETAIL_OUTPUT)
    await getMagpieGroupDetail('group/my-split', { binaryPath: '/bin/magpie', runImpl })
    await addMagpieGroup(
      { name: 'My Split', models: ['demo/m1', 'demo/m2'], routing: 'order', stays: 'session' },
      { binaryPath: '/bin/magpie', runImpl }
    )
    await updateMagpieGroup(
      { id: 'my-split', note: 'For work', routing: 'smart' },
      { binaryPath: '/bin/magpie', runImpl }
    )
    await deleteMagpieGroup('my-split', { binaryPath: '/bin/magpie', runImpl })
    await restoreMagpieGroup('auto-glm-5-3', { binaryPath: '/bin/magpie', runImpl })

    expect(calls).toEqual([
      ['group', 'group/my-split'],
      ['group', 'add', 'My Split', 'models=demo/m1,demo/m2', 'routing=order', 'stays=session'],
      ['group', 'set', 'my-split', 'routing=smart', 'note=For work'],
      ['group', 'rm', 'my-split'],
      ['group', 'restore', 'auto-glm-5-3']
    ])
  })

  it('executes group rule add, delete, and move cleanly', async () => {
    const { calls, runImpl } = createMockRunner()
    await addMagpieGroupRule(
      {
        groupId: 'group/my-split',
        useModels: ['demo/m2'],
        useEffort: 'high',
        tokens: '100k',
        images: true,
        effort: 'medium',
        agents: ['claude', 'codex'],
        intent: 'hard debugging',
        compact: true,
        time: '09:00-18:00',
        days: 'mon-fri',
        tz: 'Asia/Shanghai'
      },
      { binaryPath: '/bin/magpie', runImpl }
    )
    await deleteMagpieGroupRule('my-split', 1, { binaryPath: '/bin/magpie', runImpl })
    await moveMagpieGroupRule('my-split', 2, 1, { binaryPath: '/bin/magpie', runImpl })

    expect(calls).toEqual([
      [
        'group',
        'rule',
        'add',
        'group/my-split',
        'use=demo/m2',
        'use-effort=high',
        'tokens=100k',
        'images',
        'effort=medium',
        'agents=claude,codex',
        'intent=hard debugging',
        'compact',
        'time=09:00-18:00',
        'days=mon-fri',
        'tz=Asia/Shanghai'
      ],
      ['group', 'rule', 'rm', 'my-split', '1'],
      ['group', 'rule', 'mv', 'my-split', '2', '1']
    ])
  })

  it('rejects invalid group ids, member specs, and rule indices before spawn', async () => {
    const { calls, runImpl } = createMockRunner()
    await expect(
      deleteMagpieGroup('--force', { binaryPath: '/bin/magpie', runImpl })
    ).rejects.toThrow('Invalid routing group id')
    await expect(
      addMagpieGroup({ name: 'Bad', models: ['a,b'] }, { binaryPath: '/bin/magpie', runImpl })
    ).rejects.toThrow('Invalid group model member')
    await expect(
      deleteMagpieGroupRule('my-split', 0, { binaryPath: '/bin/magpie', runImpl })
    ).rejects.toThrow('Invalid rule index')
    expect(calls).toHaveLength(0)
  })
})
