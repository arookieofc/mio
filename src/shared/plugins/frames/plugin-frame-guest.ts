/** `sendToHost` / `webview.send` channel carrying the `{mio:1, …}` envelopes. */
export const PLUGIN_FRAME_IPC_CHANNEL = 'mio-plugin-frame'
/** Preload → host only: modifier chords from trusted keydowns, the one source of a guest save. */
export const PLUGIN_FRAME_KEY_CHANNEL = 'mio-plugin-frame-key'
/** One-shot main-world handoff from the guest preload to Mio's injected frame shell. */
export const PLUGIN_FRAME_TRANSPORT_GLOBAL = '__mioPluginFrameTransport'
/** One-shot main-world hook letting Mio's declarative boot script post `ui.*` events. */
export const PLUGIN_DECLARATIVE_POST_GLOBAL = '__mioDeclarativePost'
