import {
  OrcaImportApplyParams,
  OrcaImportInspectParams
} from '../../../../../shared/rpc-contract/orca-import/orca-import-params'
import { defineMethod } from '../../core'

export const ORCA_IMPORT_METHODS = [
  defineMethod({
    name: 'orcaImport.inspect',
    permission: 'settings-write',
    params: OrcaImportInspectParams,
    handler: (params, { runtime, clientKind }) => {
      if (clientKind === 'mobile') {
        throw new Error('Orca import is unavailable from mobile clients.')
      }
      return runtime.inspectOrcaImport(params ?? undefined)
    }
  }),
  defineMethod({
    name: 'orcaImport.apply',
    permission: 'settings-write',
    params: OrcaImportApplyParams,
    handler: (params, { runtime, clientKind }) => {
      if (clientKind === 'mobile') {
        throw new Error('Orca import is unavailable from mobile clients.')
      }
      return runtime.applyOrcaImport(params)
    }
  })
] as const
