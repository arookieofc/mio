import { copyFileSync, lstatSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { MIOD_WINDOWS_PROCESS_TREE_FILENAME } from '../../../../src/shared/remote-runtime/miod-distribution/miod-artifacts.ts'
import {
  inspectWindowsProcessTreeAddon,
  windowsProcessTreeAddonPath
} from '../../native-build/windows/windows-process-tree-gyp-rebuild.mjs'

const { PE_MACHINE, describePeMachine, readPeMachine } = createRequire(import.meta.url)(
  '../../native-build/windows/windows-pe-machine.cjs'
)

export function stageMiodWindowsProcessTree(
  root,
  outputDir,
  target,
  host = { platform: process.platform, arch: process.arch }
) {
  if (!target.startsWith('win32-')) {
    return
  }
  const arch = target.slice('win32-'.length)
  let source = join(
    root,
    '.build',
    'windows-process-tree',
    arch,
    MIOD_WINDOWS_PROCESS_TREE_FILENAME
  )
  // Ordinary Windows installs already compile this N-API addon for the host.
  if (target === `${host.platform}-${host.arch}` && !lstatSync(source, { throwIfNoEntry: false })) {
    source = windowsProcessTreeAddonPath(
      join(root, 'node_modules', '@vscode', 'windows-process-tree')
    )
  }
  if (inspectWindowsProcessTreeAddon(source) !== 'clean') {
    throw new Error(
      `Miod ${target} requires a patched process reader. On Windows, run: ` +
        `node config/scripts/native-build/windows/build-windows-process-tree-addon.mjs --arch=${arch}`
    )
  }
  const machine = readPeMachine(source)
  if (machine !== PE_MACHINE[arch]) {
    throw new Error(`Miod ${target} process reader has ${describePeMachine(machine)}`)
  }
  copyFileSync(source, join(outputDir, MIOD_WINDOWS_PROCESS_TREE_FILENAME))
}
