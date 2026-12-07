import { keybindingMatchesAction } from '../../../../../../shared/keybindings/matching'
import type { PasteFileExplorerClipboard } from '../mutations/use-file-explorer-clipboard-paste'
import type { TreeNode } from '../tree/file-explorer-types'

export type ExplorerClipboardCommands = {
  pasteFiles: PasteFileExplorerClipboard
  copyFiles: (node: TreeNode) => boolean
  cutFiles: (node: TreeNode) => boolean
  clearCut: () => boolean
}

export function tryHandleFileExplorerClipboardKeys(
  event: KeyboardEvent,
  platform: Parameters<typeof keybindingMatchesAction>[2],
  keybindings: Parameters<typeof keybindingMatchesAction>[3],
  commands: ExplorerClipboardCommands | undefined,
  node: TreeNode | null
): boolean {
  if (!commands || event.repeat) {
    return false
  }
  const handled =
    (event.key === 'Escape' && commands.clearCut()) ||
    (keybindingMatchesAction('fileExplorer.copyFiles', event, platform, keybindings) &&
      !!node &&
      !node.outsideProject &&
      commands.copyFiles(node)) ||
    (keybindingMatchesAction('fileExplorer.cutFiles', event, platform, keybindings) &&
      !!node &&
      !node.outsideProject &&
      commands.cutFiles(node)) ||
    (keybindingMatchesAction('fileExplorer.pasteFiles', event, platform, keybindings) &&
      commands.pasteFiles(node))
  if (handled) {
    event.preventDefault()
  }
  return handled
}
