import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { isQualifiedPluginKey } from '../../../shared/plugins/frames/plugin-tab-key'
import { pluginRelativeDirectorySchema } from '../../../shared/plugins/manifest/plugin-manifest-fields'
import { hasOfficialPluginPublisher } from '../../../shared/plugins/catalog/plugin-marketplace'
import '../discovery/plugin-discovery'
import '../installation/plugin-install'
import '../installation/plugin-install-lockfile-store'
import '../installation/plugin-removal'
import '../installation/plugin-install-staging'
import '../installation/plugin-current-pointer'
import '../artifacts/plugin-content-hash'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'

export const BUNDLED_PLUGIN_INDEX_FILENAME = 'bundled-plugins.json'
const BUNDLED_PLUGIN_INDEX_MAX_BYTES = 64 * 1024

const bundledPluginIndexSchema = lazyZodSchema(() =>
  z
    .object({
      version: z.literal(1),
      plugins: z
        .array(
          z
            .object({
              pluginKey: z
                .string()
                .refine(isQualifiedPluginKey, 'invalid qualified plugin identity')
                .refine(
                  hasOfficialPluginPublisher,
                  'bundled plugins must use the official publisher'
                ),
              path: pluginRelativeDirectorySchema,
              contentHash: z.string().regex(/^[0-9a-f]{64}$/)
            })
            .strict()
        )
        .max(32)
    })
    .strict()
    .superRefine((index, ctx) => {
      const keys = new Set<string>()
      for (const [entryIndex, plugin] of index.plugins.entries()) {
        if (keys.has(plugin.pluginKey)) {
          ctx.addIssue({
            code: 'custom',
            path: ['plugins', entryIndex, 'pluginKey'],
            message: 'duplicate bundled plugin identity'
          })
        }
        keys.add(plugin.pluginKey)
      }
    })
)

async function readBundledPluginIndex(
  root: string
): Promise<z.infer<typeof bundledPluginIndexSchema>> {
  const indexPath = join(root, BUNDLED_PLUGIN_INDEX_FILENAME)
  const metadata = await stat(indexPath)
  if (!metadata.isFile() || metadata.size > BUNDLED_PLUGIN_INDEX_MAX_BYTES) {
    throw new Error(`bundled plugin index exceeds ${BUNDLED_PLUGIN_INDEX_MAX_BYTES} bytes`)
  }
  return bundledPluginIndexSchema.parse(JSON.parse(await readFile(indexPath, 'utf8')))
}

/** Whether this release ships the plugin; false when the index can't be read. */
export async function isBundledPluginKey(root: string, pluginKey: string): Promise<boolean> {
  if (!hasOfficialPluginPublisher(pluginKey)) {
    return false
  }
  const index = await readBundledPluginIndex(root).catch(() => null)
  return index?.plugins.some((entry) => entry.pluginKey === pluginKey) ?? false
}
