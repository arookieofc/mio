import { describe, expect, it, vi } from 'vitest'
import type { MagpieCliRunResult } from './magpie-cli-runner'
import { listMagpieProviders, parseMagpieProvidersList } from './magpie-providers'

const ON = '●'
const OFF = '○'
const ARROW = '←'

const PROVIDERS_OUTPUT = [
  `  codexapis custom      codexapis      www.codexapis.com             ${OFF} switched off                                                  2 models                             magpie provider on codexapis`,
  `  ChatGPT               codex          chatgpt.com                   ${ON} signed in as arookieofc@gmail.com                            3 of 8 models · fetched 45m ago      `,
  `  OpenRouter            openrouter     openrouter.ai                 ${ON} sk-o…cd48                                                     1 models                             `,
  `  Devin                 devin                                        ${ON} signed in as arookieofc@gmail.com · a-rookie-of-C-language   3 of 96 models · fetched 46m ago     ${ARROW} Claude Code, Codex`,
  `  Mistral Vibe (Auto)   mistral-vibe   mistral-vibe                  ${ON} signed in as API key …NpK9                                    3 of 9 models · fetched 46m ago      `,
  ''
].join('\n')

describe('parseMagpieProvidersList', () => {
  it('parses provider rows with hosts, status and model counts', () => {
    const providers = parseMagpieProvidersList(PROVIDERS_OUTPUT)
    expect(providers).toHaveLength(5)
    expect(providers[0]).toMatchObject({
      name: 'codexapis',
      id: 'codexapis',
      custom: true,
      host: 'www.codexapis.com',
      enabled: false,
      signedInAs: null,
      totalModels: 2,
      activeModels: null
    })
    expect(providers[1]).toMatchObject({
      name: 'ChatGPT',
      id: 'codex',
      custom: false,
      host: 'chatgpt.com',
      enabled: true,
      signedInAs: 'arookieofc@gmail.com',
      activeModels: 3,
      totalModels: 8,
      modelsFetchedAtHint: '45m'
    })
  })

  it('never exposes key material in identities', () => {
    const providers = parseMagpieProvidersList(PROVIDERS_OUTPUT)
    const openrouter = providers.find((provider) => provider.id === 'openrouter')
    const mistral = providers.find((provider) => provider.id === 'mistral-vibe')
    expect(openrouter?.signedInAs).toBe('API key')
    expect(mistral?.signedInAs).toBe('API key')
    for (const provider of providers) {
      expect(provider.signedInAs ?? '').not.toMatch(/sk-/)
      expect(provider.signedInAs ?? '').not.toMatch(/NpK9/)
    }
  })

  it('parses empty hosts and active agent arrows', () => {
    const providers = parseMagpieProvidersList(PROVIDERS_OUTPUT)
    const devin = providers.find((provider) => provider.id === 'devin')
    expect(devin?.host).toBeNull()
    expect(devin?.activeAgents).toEqual(['Claude Code', 'Codex'])
    expect(devin?.signedInAs).toBe('arookieofc@gmail.com · a-rookie-of-C-language')
  })

  it('ignores noise lines without status glyphs', () => {
    const noisy = `plugin [info]: proxy on\n${PROVIDERS_OUTPUT}`
    expect(parseMagpieProvidersList(noisy)).toHaveLength(5)
  })
})

describe('listMagpieProviders', () => {
  it('runs the providers command through argv-only execution', async () => {
    const calls: string[][] = []
    const runImpl = vi.fn(async (_program: string, args: string[]): Promise<MagpieCliRunResult> => {
      calls.push(args)
      return { code: 0, stdout: PROVIDERS_OUTPUT, stderr: '', timedOut: false }
    })
    const providers = await listMagpieProviders({ binaryPath: '/bin/magpie', runImpl })
    expect(calls).toEqual([['providers']])
    expect(providers).toHaveLength(5)
  })
})
