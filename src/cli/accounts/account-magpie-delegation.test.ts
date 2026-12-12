import { describe, expect, it, vi } from 'vitest'
import type { HandlerContext } from '../dispatch/dispatch'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  tryHandleMagpieAccountAdd,
  tryHandleMagpieAccountList,
  tryHandleMagpieAccountRemove,
  tryHandleMagpieAccountSelect
} from './account-magpie-delegation'

function makeContext(
  flagsObj: Record<string, string | boolean>,
  callMock: ReturnType<typeof vi.fn>
): HandlerContext {
  return {
    flags: new Map(Object.entries(flagsObj)),
    json: true,
    cwd: 'D:\\code\\orca',
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test stub implements RuntimeClient.call for delegation assertions.
    client: {
      call: callMock
    } as unknown as HandlerContext['client']
  }
}

describe('account-magpie-delegation', () => {
  it('returns false when magpie.status reports binary not found or throws method_not_found', async () => {
    const missingBin = vi.fn().mockResolvedValue({
      result: { binary: { found: false, path: null } }
    })
    expect(await tryHandleMagpieAccountList(makeContext({}, missingBin))).toBe(false)
    expect(missingBin).toHaveBeenCalledTimes(1)

    const oldRuntime = vi.fn().mockRejectedValue(new Error('Unknown method: magpie.status'))
    expect(
      await tryHandleMagpieAccountSelect(makeContext({ agent: 'claude', account: 'a' }, oldRuntime))
    ).toBe(false)
  })

  it('delegates list, select, and rm to Magpie RPCs when Magpie binary is present', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const call = vi.fn(async (method: string) => {
      if (method === 'magpie.status') {
        return { result: { binary: { found: true, path: '/usr/local/bin/magpie' } } }
      }
      return {
        result: {
          accounts: [
            {
              agent: 'claude',
              user: 'alice@example.com',
              plan: 'Max',
              active: true,
              on: true,
              windows: [],
              readAt: null
            }
          ]
        }
      }
    })

    expect(await tryHandleMagpieAccountList(makeContext({ agent: 'claude' }, call))).toBe(true)
    expect(call).toHaveBeenCalledWith('magpie.accounts', { agent: 'claude' })

    expect(
      await tryHandleMagpieAccountSelect(
        makeContext({ agent: 'claude', account: 'alice@example.com' }, call)
      )
    ).toBe(true)
    expect(call).toHaveBeenCalledWith('magpie.switchAccount', {
      agent: 'claude',
      target: 'alice@example.com'
    })

    expect(
      await tryHandleMagpieAccountRemove(
        makeContext({ agent: 'claude', account: 'alice@example.com' }, call)
      )
    ).toBe(true)
    expect(call).toHaveBeenCalledWith('magpie.forgetAccount', {
      agent: 'claude',
      target: 'alice@example.com'
    })
    vi.restoreAllMocks()
  })

  it('delegates account add to `magpie accounts add` and validates --host', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const call = vi.fn(async (method: string) => {
      if (method === 'magpie.status') {
        return { result: { binary: { found: true, path: '/usr/local/bin/magpie' } } }
      }
      return { result: { accounts: [] } }
    })
    const runInTerminal = vi.fn().mockResolvedValue(undefined)

    expect(
      await tryHandleMagpieAccountAdd(
        makeContext({ agent: 'copilot', host: 'company.ghe.com' }, call),
        runInTerminal
      )
    ).toBe(true)
    expect(runInTerminal).toHaveBeenCalledWith(
      '/usr/local/bin/magpie',
      ['accounts', 'add', 'copilot', '--host', 'company.ghe.com'],
      {},
      true,
      expect.objectContaining({ registering: true })
    )

    await expect(
      tryHandleMagpieAccountAdd(
        makeContext({ agent: 'claude', host: 'company.ghe.com' }, call),
        runInTerminal
      )
    ).rejects.toBeInstanceOf(RuntimeClientError)
    vi.restoreAllMocks()
  })
})
