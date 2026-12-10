import type { HandlerGroup } from '../dispatch/handler-group-manifest'

export const MAGPIE_HANDLER_GROUP: HandlerGroup = {
  name: 'magpie',
  keys: [
    'magpie status',
    'magpie models',
    'magpie quotas',
    'magpie usage',
    'magpie web start',
    'magpie web stop',
    'magpie gateway start',
    'magpie gateway stop',
    'magpie agents',
    'magpie agent set',
    'magpie agent disconnect',
    'magpie profiles',
    'magpie profile save',
    'magpie profile use',
    'magpie profile rm',
    'magpie groups',
    'magpie sync',
    'magpie accounts',
    'magpie account switch',
    'magpie account refresh',
    'magpie providers',
    'magpie sessions',
    'magpie logs'
  ],
  load: async () => (await import('./magpie.js')).MAGPIE_HANDLERS
}
