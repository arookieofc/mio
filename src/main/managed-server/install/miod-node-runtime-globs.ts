import {
  MIOD_NODE_RUNTIME_DIR_PREFIX,
  MIOD_NODE_RUNTIME_POSIX_EXECUTABLE,
  MIOD_RUNTIMES_DIRNAME
} from '../../../shared/remote-runtime/miod-distribution/miod-artifacts'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { RELAY_REMOTE_DIR } from './remote-install-root'
import { MIOD_MACHINE_HOMES_DIRNAME } from '../host-state/miod-machine-home'

/** POSIX shell glob words for miod's pinned Node runtimes; machine homes may hold other architectures, so callers must self-test each match. */
export function miodPosixNodeRuntimeGlobs(): [string, string] {
  const store = `${RELAY_REMOTE_DIR}/${MIOD_RUNTIMES_DIRNAME}/${MIOD_NODE_RUNTIME_DIR_PREFIX}`
  const executable = `/${MIOD_NODE_RUNTIME_POSIX_EXECUTABLE}`
  const machineStores = `${RELAY_REMOTE_DIR}/${MIOD_MACHINE_HOMES_DIRNAME}/`
  return [
    `"$HOME"/${quotePosixShell(store)}*${quotePosixShell(executable)}`,
    `"$HOME"/${quotePosixShell(machineStores)}*/${quotePosixShell(store)}*${quotePosixShell(executable)}`
  ]
}
