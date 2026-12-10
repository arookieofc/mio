import { runKeyedSerializedOperation } from '../../../shared/concurrency/keyed-serialized-operations'

/** Serializes install, rollback and removal per plugins directory so lock writes never interleave. */
const pluginMutationChains = new Map<string, Promise<void>>()

export async function serializePluginMutation<T>(
  pluginsDir: string,
  operation: () => Promise<T>
): Promise<T> {
  return runKeyedSerializedOperation(pluginMutationChains, pluginsDir, operation)
}
