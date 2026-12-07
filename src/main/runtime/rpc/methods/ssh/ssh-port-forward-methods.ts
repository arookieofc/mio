import { defineMethod } from '../../core'
import { getRegisteredSshPortForwardHandlers } from '../../../../ssh/port-forwarding/ssh-port-forward-registry'
import {
  SshAddPortForward,
  SshEnsurePortForward,
  SshListPortForwards,
  SshRemovePortForward,
  SshRemoveSavedPortForward,
  SshTarget,
  SshUpdatePortForward
} from '../../../../../shared/rpc-contract/ssh/ssh-params'

export const SSH_PORT_FORWARD_METHODS = [
  defineMethod({
    name: 'ssh.addPortForward',
    permission: 'workspace',
    params: SshAddPortForward,
    handler: (params) => getRegisteredSshPortForwardHandlers().addPortForward(params)
  }),
  defineMethod({
    name: 'ssh.ensurePortForward',
    permission: 'workspace',
    params: SshEnsurePortForward,
    handler: (params) => getRegisteredSshPortForwardHandlers().ensurePortForward(params)
  }),
  defineMethod({
    name: 'ssh.updatePortForward',
    permission: 'workspace',
    params: SshUpdatePortForward,
    handler: (params) => getRegisteredSshPortForwardHandlers().updatePortForward(params)
  }),
  defineMethod({
    name: 'ssh.removePortForward',
    permission: 'workspace',
    params: SshRemovePortForward,
    handler: (params) => getRegisteredSshPortForwardHandlers().removePortForward(params)
  }),
  defineMethod({
    name: 'ssh.listPortForwards',
    permission: 'workspace',
    params: SshListPortForwards,
    handler: (params) => getRegisteredSshPortForwardHandlers().listPortForwards(params)
  }),
  defineMethod({
    name: 'ssh.listUnrestoredPortForwards',
    permission: 'workspace',
    params: SshTarget,
    handler: (params) =>
      getRegisteredSshPortForwardHandlers().listUnrestoredPortForwards({
        targetId: params.targetId
      })
  }),
  defineMethod({
    name: 'ssh.removeSavedPortForward',
    permission: 'workspace',
    params: SshRemoveSavedPortForward,
    handler: async (params) => {
      await getRegisteredSshPortForwardHandlers().removeSavedPortForward(params)
      return { removed: true }
    }
  }),
  defineMethod({
    name: 'ssh.listDetectedPorts',
    permission: 'workspace',
    params: SshTarget,
    handler: (params) =>
      getRegisteredSshPortForwardHandlers().listDetectedPorts({ targetId: params.targetId })
  })
]
