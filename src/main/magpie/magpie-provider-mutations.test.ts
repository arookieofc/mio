import { describe, expect, it, vi } from 'vitest'
import type { MagpieCliRunResult } from './magpie-cli-runner'
import {
  addMagpieProvider,
  listMagpiePresets,
  parseMagpiePresetsList,
  removeMagpieProvider,
  setMagpieProviderEnabled,
  setMagpieProviderKey,
  testMagpieProvider
} from './magpie-provider-mutations'

const PRESETS_OUTPUT = [
  '  partners (sponsors)',
  '  Kimi Code                     kimi            magpie provider add kimi <key>',
  '  vendors',
  '  Google Vertex AI              google-vertex   magpie provider add google-vertex project=<project id>',
  '  DeepSeek                      deepseek        magpie provider add deepseek <key>',
  '  Zhipu GLM                     zhipu           ✓ added',
  '  relays',
  '  OpenCode Zen                  opencode-zen    magpie provider add opencode-zen',
  ''
].join('\n')

function createMockRunner(stdout = '', code = 0, stderr = '') {
  const calls: { program: string; args: string[]; input?: string }[] = []
  const runImpl = vi.fn(
    async (program: string, args: string[], input?: string): Promise<MagpieCliRunResult> => {
      calls.push({ program, args, input })
      return { code, stdout, stderr, timedOut: false }
    }
  )
  return { calls, runImpl }
}

describe('parseMagpiePresetsList', () => {
  it('parses sections, added state, and key requirement from real magpie presets output', () => {
    const presets = parseMagpiePresetsList(`\u001b[36m${PRESETS_OUTPUT}\u001b[0m`)
    expect(presets).toEqual([
      {
        section: 'partners (sponsors)',
        name: 'Kimi Code',
        id: 'kimi',
        added: false,
        requiresKey: true
      },
      {
        section: 'vendors',
        name: 'Google Vertex AI',
        id: 'google-vertex',
        added: false,
        requiresKey: false
      },
      { section: 'vendors', name: 'DeepSeek', id: 'deepseek', added: false, requiresKey: true },
      { section: 'vendors', name: 'Zhipu GLM', id: 'zhipu', added: true, requiresKey: false },
      {
        section: 'relays',
        name: 'OpenCode Zen',
        id: 'opencode-zen',
        added: false,
        requiresKey: false
      }
    ])
  })
})

describe('magpie provider mutations', () => {
  it('lists presets via argv-only execution', async () => {
    const { calls, runImpl } = createMockRunner(PRESETS_OUTPUT)
    const presets = await listMagpiePresets({ binaryPath: '/bin/magpie', runImpl })
    expect(calls).toEqual([{ program: '/bin/magpie', args: ['presets'], input: undefined }])
    expect(presets).toHaveLength(5)
  })

  it('passes preset API keys only via stdin and never in argv', async () => {
    const { calls, runImpl } = createMockRunner()
    await addMagpieProvider(
      { mode: 'preset', preset: 'deepseek', apiKey: 'sk-test-secret-999', id: 'deepseek-work' },
      { binaryPath: '/bin/magpie', runImpl }
    )
    expect(calls).toEqual([
      {
        program: '/bin/magpie',
        args: ['provider', 'add', 'deepseek', '-', 'id=deepseek-work'],
        input: 'sk-test-secret-999\n'
      }
    ])
    expect(calls[0]?.args.join(' ')).not.toContain('sk-test-secret-999')
  })

  it('adds a custom provider without key in argv and sets key via stdin', async () => {
    const { calls, runImpl } = createMockRunner()
    await addMagpieProvider(
      {
        mode: 'custom',
        name: 'My Relay',
        endpointKind: 'anthropic',
        url: 'https://relay.example.com/v1',
        apiKey: 'sk-custom-abc',
        models: 'claude-sonnet-4, claude-opus-4'
      },
      { binaryPath: '/bin/magpie', runImpl }
    )
    expect(calls).toEqual([
      {
        program: '/bin/magpie',
        args: [
          'provider',
          'add',
          'My Relay',
          'id=my-relay',
          'anthropic=https://relay.example.com/v1',
          'models=claude-sonnet-4,claude-opus-4'
        ],
        input: undefined
      },
      {
        program: '/bin/magpie',
        args: ['provider', 'key', 'my-relay', '-'],
        input: 'sk-custom-abc\n'
      }
    ])
  })

  it('updates key via stdin and toggles/removes providers cleanly', async () => {
    const { calls, runImpl } = createMockRunner()
    await setMagpieProviderKey('deepseek', 'sk-rotated-123', { binaryPath: '/bin/magpie', runImpl })
    await setMagpieProviderEnabled('deepseek', false, { binaryPath: '/bin/magpie', runImpl })
    await removeMagpieProvider('deepseek', { binaryPath: '/bin/magpie', runImpl })

    expect(calls).toEqual([
      {
        program: '/bin/magpie',
        args: ['provider', 'key', 'deepseek', '-'],
        input: 'sk-rotated-123\n'
      },
      { program: '/bin/magpie', args: ['provider', 'off', 'deepseek'], input: undefined },
      { program: '/bin/magpie', args: ['provider', 'rm', 'deepseek'], input: undefined }
    ])
  })

  it('redacts secrets from test results and CLI failures', async () => {
    const okRunner = createMockRunner('connected with Bearer tok_secret_xyz123')
    const okRes = await testMagpieProvider('deepseek', {
      binaryPath: '/bin/magpie',
      runImpl: okRunner.runImpl
    })
    expect(okRes.ok).toBe(true)
    expect(okRes.output).not.toContain('tok_secret_xyz123')
    expect(okRes.output).toContain('Bearer \u2026')

    const failRunner = createMockRunner('', 1, 'auth failed for sk-badsecret12345')
    const failRes = await testMagpieProvider('deepseek', {
      binaryPath: '/bin/magpie',
      runImpl: failRunner.runImpl
    })
    expect(failRes.ok).toBe(false)
    expect(failRes.output).not.toContain('sk-badsecret12345')
    expect(failRes.output).toContain('sk-\u2026')
  })

  it('rejects unsafe provider ids, urls, and control characters before spawn', async () => {
    const { calls, runImpl } = createMockRunner()
    await expect(
      setMagpieProviderEnabled('--bad', true, { binaryPath: '/bin/magpie', runImpl })
    ).rejects.toThrow('Invalid provider id')
    await expect(
      addMagpieProvider(
        { mode: 'custom', name: 'Bad', endpointKind: 'url', url: 'ftp://evil.example/v1' },
        { binaryPath: '/bin/magpie', runImpl }
      )
    ).rejects.toThrow('http or https')
    await expect(
      setMagpieProviderKey('deepseek', 'sk-line1\nsk-line2', { binaryPath: '/bin/magpie', runImpl })
    ).rejects.toThrow('Invalid provider API key')
    expect(calls).toHaveLength(0)
  })
})
