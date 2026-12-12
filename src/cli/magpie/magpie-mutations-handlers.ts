import {
  MAGPIE_REQUEST_WINDOWS,
  type MagpieAccountsResponse,
  type MagpiePresetsResponse,
  type MagpieProviderEndpointKind,
  type MagpieProviderTestResponse,
  type MagpieProvidersResponse,
  type MagpieRequestWindow,
  type MagpieRequestsResponse
} from '../../shared/magpie/magpie-types'
import {
  getOptionalNumberFlag,
  getOptionalStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import { readApiKeyFromStdin } from '../arguments/stdin-api-key'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { optionalEnumFlag } from './magpie-cli-validation'
import {
  formatMagpieAccountForgotten,
  formatMagpiePresets,
  formatMagpieProviderAdded,
  formatMagpieProviderKeyUpdated,
  formatMagpieProviderRemoved,
  formatMagpieProviderTest,
  formatMagpieProviderToggled,
  formatMagpieRequests
} from './magpie-format-mutations'
import { MAGPIE_GROUP_MUTATION_HANDLERS } from './magpie-group-cli-handlers'

const ENDPOINT_KINDS = ['url', 'anthropic', 'responses', 'gemini'] as const
const REQUEST_WINDOWS = new Set<string>(MAGPIE_REQUEST_WINDOWS)

export type MagpieKeyReader = () => Promise<string>

function defaultKeyReader(): Promise<string> {
  return readApiKeyFromStdin({
    name: 'a provider API key',
    pipeExample: 'echo sk-... | mio magpie provider key deepseek',
    maxLength: 4096
  })
}

export function createMagpieMutationHandlers(deps?: {
  readKey?: MagpieKeyReader
}): Record<string, CommandHandler> {
  const readKey = deps?.readKey ?? defaultKeyReader

  const magpiePresets: CommandHandler = async ({ client, json }) => {
    const response = await client.call<MagpiePresetsResponse>('magpie.presets')
    printResult(response, json, formatMagpiePresets)
  }

  const magpieProviderAdd: CommandHandler = async ({ flags, client, json }) => {
    const target = getRequiredStringFlag(flags, 'target')
    const url = getOptionalStringFlag(flags, 'url')
    const endpointRaw = getOptionalStringFlag(flags, 'endpoint')
    const id = getOptionalStringFlag(flags, 'id')
    const name = getOptionalStringFlag(flags, 'name')
    const models = getOptionalStringFlag(flags, 'models')
    const useStdinKey = flags.get('key-stdin') === true

    if (!url && (endpointRaw || models)) {
      throw new RuntimeClientError('invalid_argument', '--endpoint and --models require --url')
    }
    const endpointKind =
      optionalEnumFlag<MagpieProviderEndpointKind>(
        endpointRaw,
        new Set(ENDPOINT_KINDS),
        'endpoint'
      ) ?? 'url'
    const apiKey = useStdinKey ? await readKey() : undefined

    const params = url
      ? {
          mode: 'custom' as const,
          name: name ?? target,
          ...(id ? { id } : {}),
          endpointKind,
          url,
          ...(apiKey ? { apiKey } : {}),
          ...(models ? { models } : {})
        }
      : {
          mode: 'preset' as const,
          preset: target,
          ...(id ? { id } : {}),
          ...(name ? { name } : {}),
          ...(apiKey ? { apiKey } : {})
        }

    const response = await client.call<MagpieProvidersResponse>('magpie.addProvider', params)
    printResult(response, json, (value) => formatMagpieProviderAdded(value, target))
  }

  const toggleProvider = (enabled: boolean): CommandHandler => {
    return async ({ flags, client, json }) => {
      const id = getRequiredStringFlag(flags, 'id')
      const response = await client.call<MagpieProvidersResponse>('magpie.setProviderEnabled', {
        id,
        enabled
      })
      printResult(response, json, (value) => formatMagpieProviderToggled(value, id, enabled))
    }
  }

  const magpieProviderKey: CommandHandler = async ({ flags, client, json }) => {
    const id = getRequiredStringFlag(flags, 'id')
    const apiKey = await readKey()
    const response = await client.call<MagpieProvidersResponse>('magpie.setProviderKey', {
      id,
      apiKey
    })
    printResult(response, json, (value) => formatMagpieProviderKeyUpdated(value, id))
  }

  const magpieProviderTest: CommandHandler = async ({ flags, client, json }) => {
    const id = getRequiredStringFlag(flags, 'id')
    const response = await client.call<MagpieProviderTestResponse>('magpie.testProvider', { id })
    printResult(response, json, formatMagpieProviderTest)
  }

  const magpieProviderRm: CommandHandler = async ({ flags, client, json }) => {
    const id = getRequiredStringFlag(flags, 'id')
    const response = await client.call<MagpieProvidersResponse>('magpie.deleteProvider', { id })
    printResult(response, json, (value) => formatMagpieProviderRemoved(value, id))
  }

  const magpieAccountForget: CommandHandler = async ({ flags, client, json }) => {
    const agent = getRequiredStringFlag(flags, 'agent')
    const target = getRequiredStringFlag(flags, 'target')
    const response = await client.call<MagpieAccountsResponse>('magpie.forgetAccount', {
      agent,
      target
    })
    printResult(response, json, (value) => formatMagpieAccountForgotten(value, agent, target))
  }

  const magpieRequests: CommandHandler = async ({ flags, client, json }) => {
    const window = optionalEnumFlag<MagpieRequestWindow>(
      getOptionalStringFlag(flags, 'window'),
      REQUEST_WINDOWS,
      'window'
    )
    const limit = getOptionalNumberFlag(flags, 'limit')
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 200)) {
      throw new RuntimeClientError(
        'invalid_argument',
        '--limit must be an integer between 1 and 200'
      )
    }
    const provider = getOptionalStringFlag(flags, 'provider')
    const account = getOptionalStringFlag(flags, 'account')
    const response = await client.call<MagpieRequestsResponse>('magpie.requests', {
      ...(window ? { window } : {}),
      ...(limit !== undefined ? { limit } : {}),
      ...(provider ? { provider } : {}),
      ...(account ? { account } : {})
    })
    printResult(response, json, formatMagpieRequests)
  }

  return {
    'magpie presets': magpiePresets,
    'magpie provider add': magpieProviderAdd,
    'magpie provider enable': toggleProvider(true),
    'magpie provider disable': toggleProvider(false),
    'magpie provider key': magpieProviderKey,
    'magpie provider test': magpieProviderTest,
    'magpie provider rm': magpieProviderRm,
    'magpie account forget': magpieAccountForget,
    'magpie requests': magpieRequests,
    ...MAGPIE_GROUP_MUTATION_HANDLERS
  }
}

export const MAGPIE_MUTATION_HANDLERS: Record<string, CommandHandler> =
  createMagpieMutationHandlers()
