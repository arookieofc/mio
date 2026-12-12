import {
  MAGPIE_GROUP_ROUTING_STRATEGIES,
  MAGPIE_GROUP_STAYS_MODES,
  type MagpieGroupsResponse,
  type MagpieRoutingGroupDetail
} from '../../shared/magpie/magpie-types'
import {
  getOptionalStringFlag,
  getOptionalStringFlagAllowingEmpty,
  getRequiredStringFlag
} from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { optionalEnumFlag, positiveIntFlag, splitCsvFlag } from './magpie-cli-validation'
import { formatMagpieGroupDetail, formatMagpieGroupMutation } from './magpie-format-mutations'

const STRATEGIES = new Set<string>(MAGPIE_GROUP_ROUTING_STRATEGIES)
const STAYS_MODES = new Set<string>(MAGPIE_GROUP_STAYS_MODES)

const magpieGroupShow: CommandHandler = async ({ flags, client, json }) => {
  const id = getRequiredStringFlag(flags, 'id')
  const response = await client.call<MagpieRoutingGroupDetail>('magpie.groupDetail', { id })
  printResult(response, json, formatMagpieGroupDetail)
}

const magpieGroupAdd: CommandHandler = async ({ flags, client, json }) => {
  const name = getRequiredStringFlag(flags, 'name')
  const models = splitCsvFlag(getRequiredStringFlag(flags, 'models'))
  if (models.length === 0) {
    throw new RuntimeClientError('invalid_argument', '--models must contain at least one model')
  }
  const routing = optionalEnumFlag(getOptionalStringFlag(flags, 'routing'), STRATEGIES, 'routing')
  const stays = optionalEnumFlag(getOptionalStringFlag(flags, 'stays'), STAYS_MODES, 'stays')
  const response = await client.call<MagpieGroupsResponse>('magpie.addGroup', {
    name,
    models,
    ...(routing ? { routing } : {}),
    ...(stays ? { stays } : {})
  })
  printResult(response, json, (value) => formatMagpieGroupMutation(value, 'Created group', name))
}

const magpieGroupSet: CommandHandler = async ({ flags, client, json }) => {
  const id = getRequiredStringFlag(flags, 'id')
  const name = getOptionalStringFlag(flags, 'name')
  const modelsRaw = getOptionalStringFlag(flags, 'models')
  const models = modelsRaw !== undefined ? splitCsvFlag(modelsRaw) : undefined
  if (models && models.length === 0) {
    throw new RuntimeClientError('invalid_argument', '--models must contain at least one model')
  }
  const routing = optionalEnumFlag(getOptionalStringFlag(flags, 'routing'), STRATEGIES, 'routing')
  const stays = optionalEnumFlag(getOptionalStringFlag(flags, 'stays'), STAYS_MODES, 'stays')
  const note = getOptionalStringFlagAllowingEmpty(flags, 'note')
  const pick = getOptionalStringFlag(flags, 'pick')
  if (
    name === undefined &&
    models === undefined &&
    routing === undefined &&
    stays === undefined &&
    note === undefined &&
    pick === undefined
  ) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Pass at least one field to update (--name, --models, --routing, --stays, --note, or --pick).'
    )
  }
  const response = await client.call<MagpieGroupsResponse>('magpie.updateGroup', {
    id,
    ...(name !== undefined ? { name } : {}),
    ...(models !== undefined ? { models } : {}),
    ...(routing !== undefined ? { routing } : {}),
    ...(stays !== undefined ? { stays } : {}),
    ...(note !== undefined ? { note } : {}),
    ...(pick !== undefined ? { pick } : {})
  })
  printResult(response, json, (value) => formatMagpieGroupMutation(value, 'Updated group', id))
}

const magpieGroupRm: CommandHandler = async ({ flags, client, json }) => {
  const id = getRequiredStringFlag(flags, 'id')
  const response = await client.call<MagpieGroupsResponse>('magpie.deleteGroup', { id })
  printResult(response, json, (value) => formatMagpieGroupMutation(value, 'Removed group', id))
}

const magpieGroupRestore: CommandHandler = async ({ flags, client, json }) => {
  const id = getRequiredStringFlag(flags, 'id')
  const response = await client.call<MagpieGroupsResponse>('magpie.restoreGroup', { id })
  printResult(response, json, (value) => formatMagpieGroupMutation(value, 'Restored group', id))
}

const magpieGroupRuleAdd: CommandHandler = async ({ flags, client, json }) => {
  const groupId = getRequiredStringFlag(flags, 'group')
  const useModels = splitCsvFlag(getRequiredStringFlag(flags, 'use'))
  if (useModels.length === 0) {
    throw new RuntimeClientError('invalid_argument', '--use must contain at least one model')
  }
  const useEffort = getOptionalStringFlag(flags, 'use-effort')
  const tokens = getOptionalStringFlag(flags, 'tokens')
  const effort = getOptionalStringFlag(flags, 'effort')
  const agentsRaw = getOptionalStringFlag(flags, 'agents')
  const agents = agentsRaw ? splitCsvFlag(agentsRaw) : undefined
  const intent = getOptionalStringFlag(flags, 'intent')
  const time = getOptionalStringFlag(flags, 'time')
  const days = getOptionalStringFlag(flags, 'days')
  const tz = getOptionalStringFlag(flags, 'tz')
  const response = await client.call<MagpieRoutingGroupDetail>('magpie.addGroupRule', {
    groupId,
    useModels,
    ...(useEffort ? { useEffort } : {}),
    ...(tokens ? { tokens } : {}),
    ...(flags.get('images') === true ? { images: true } : {}),
    ...(effort ? { effort } : {}),
    ...(agents && agents.length > 0 ? { agents } : {}),
    ...(intent ? { intent } : {}),
    ...(flags.get('compact') === true ? { compact: true } : {}),
    ...(time ? { time } : {}),
    ...(days ? { days } : {}),
    ...(tz ? { tz } : {})
  })
  printResult(response, json, formatMagpieGroupDetail)
}

const magpieGroupRuleRm: CommandHandler = async ({ flags, client, json }) => {
  const groupId = getRequiredStringFlag(flags, 'group')
  const index = positiveIntFlag(flags, 'index')
  const response = await client.call<MagpieRoutingGroupDetail>('magpie.deleteGroupRule', {
    groupId,
    index
  })
  printResult(response, json, formatMagpieGroupDetail)
}

const magpieGroupRuleMv: CommandHandler = async ({ flags, client, json }) => {
  const groupId = getRequiredStringFlag(flags, 'group')
  const from = positiveIntFlag(flags, 'from')
  const to = positiveIntFlag(flags, 'to')
  const response = await client.call<MagpieRoutingGroupDetail>('magpie.moveGroupRule', {
    groupId,
    from,
    to
  })
  printResult(response, json, formatMagpieGroupDetail)
}

export const MAGPIE_GROUP_MUTATION_HANDLERS: Record<string, CommandHandler> = {
  'magpie group show': magpieGroupShow,
  'magpie group add': magpieGroupAdd,
  'magpie group set': magpieGroupSet,
  'magpie group rm': magpieGroupRm,
  'magpie group restore': magpieGroupRestore,
  'magpie group rule add': magpieGroupRuleAdd,
  'magpie group rule rm': magpieGroupRuleRm,
  'magpie group rule mv': magpieGroupRuleMv
}
