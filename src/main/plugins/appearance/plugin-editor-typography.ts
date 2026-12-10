import type { PluginEditorTypography } from '../../../shared/plugins/workers/plugin-host-api-editor-typography'

/** What `editor.readTypography` reads: this Mio's own profile, never a remote host's. */
export type PluginEditorTypographySource = {
  read(): PluginEditorTypography
}
