// Bindings of the plugin data and desktop-interaction methods: storage, secrets, settings,
// notifications, shell.openExternal and files.saveAs.
import { PLUGIN_HOST_API } from '../../../../shared/plugins/workers/plugin-host-api'
import { bind } from './plugin-host-method-bind'
import type { PluginDataArea } from '../../../../shared/plugins/workers/plugin-panel-bridge-protocol'
import type { PluginDesktopFrameServices, PluginHostServices } from './plugin-host-method-bindings'

const api = PLUGIN_HOST_API
const OK = { ok: true } as const

export function requirePluginDesktop(services: PluginHostServices): PluginDesktopFrameServices {
  if (!services.desktop) {
    throw new Error('this method is only available in the Mio desktop app')
  }
  return services.desktop
}

/** Tells the plugin's panels and worker after a write lands. */
export function pluginDataChanged<T>(
  services: PluginHostServices,
  pluginId: string,
  area: PluginDataArea,
  key: string,
  result: T
): T {
  services.panels?.dataChanged(pluginId, area, key)
  return result
}

export function pluginOkOrThrow(result: { ok: true } | { ok: false; error: string }): typeof OK {
  if (!result.ok) {
    throw new Error(result.error)
  }
  return OK
}

export const PLUGIN_DATA_METHOD_HANDLERS = {
  'notifications.show': bind(api['notifications.show'], async (params, { pluginId, services }) =>
    services.dispatchPluginNotification({ pluginId, title: params.title, body: params.body })
  ),
  'storage.get': bind(api['storage.get'], async ({ key }, { pluginId, services }) => ({
    value: (await services.storage.get(pluginId, key)) ?? null
  })),
  'storage.set': bind(api['storage.set'], async ({ key, value }, { pluginId, services }) =>
    pluginDataChanged(
      services,
      pluginId,
      'storage',
      key,
      pluginOkOrThrow(await services.storage.set(pluginId, key, value))
    )
  ),
  'storage.delete': bind(api['storage.delete'], async ({ key }, { pluginId, services }) => {
    await services.storage.delete(pluginId, key)
    return pluginDataChanged(services, pluginId, 'storage', key, OK)
  }),
  'storage.keys': bind(api['storage.keys'], async (_params, { pluginId, services }) => ({
    keys: await services.storage.keys(pluginId)
  })),
  'secrets.get': bind(api['secrets.get'], async ({ key }, { pluginId, services }) => {
    const result = await services.secrets.get(pluginId, key)
    if (!result.ok) {
      throw new Error(result.error)
    }
    return { value: result.value }
  }),
  'secrets.set': bind(api['secrets.set'], async ({ key, value }, { pluginId, services }) =>
    pluginOkOrThrow(await services.secrets.set(pluginId, key, value))
  ),
  'secrets.delete': bind(api['secrets.delete'], async ({ key }, { pluginId, services }) => {
    await services.secrets.delete(pluginId, key)
    return OK
  }),
  'secrets.protection': bind(api['secrets.protection'], async (_params, { services }) => ({
    status: services.secrets.protection()
  })),
  'settings.get': bind(api['settings.get'], async (_params, { pluginId, services }) => ({
    settings: await services.settings.getAll(pluginId)
  })),
  'settings.set': bind(api['settings.set'], async ({ key, value }, { pluginId, services }) =>
    pluginDataChanged(
      services,
      pluginId,
      'settings',
      key,
      pluginOkOrThrow(await services.settings.set(pluginId, key, value))
    )
  ),
  'shell.openExternal': bind(
    api['shell.openExternal'],
    async ({ url }, { pluginId, services, scope }) =>
      requirePluginDesktop(services).openExternal(pluginId, url, scope)
  ),
  'files.saveAs': bind(api['files.saveAs'], async (params, { pluginId, services, scope }) => {
    const saved = await requirePluginDesktop(services).saveFile(pluginId, params, scope)
    return { status: saved ? ('saved' as const) : ('cancelled' as const) }
  })
}
