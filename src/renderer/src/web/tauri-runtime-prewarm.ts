import { prewarmTauriRuntimePairing } from './tauri-runtime-handshake'

prewarmTauriRuntimePairing()

// Start the native handshake before evaluating the renderer dependency graph.
void import('./main')
