import {
  shouldProbeClipboardPasteImage,
  type ClipboardPasteContent,
  type ReadClipboardPasteContentOptions
} from '../../../../shared/clipboard/clipboard-paste-content'
import { getRendererAppPlatform } from '@/app-shell/platform/renderer-app-platform'

/**
 * One paste's clipboard snapshot, read from the readers this client exposes. Browsers have no single
 * clipboard call like a desktop main process does, so the flavors are gathered here instead.
 */
export async function readClipboardPasteContent(
  options: ReadClipboardPasteContentOptions = {}
): Promise<ClipboardPasteContent> {
  const text = await window.api.ui.readClipboardText({ maxBytes: options.maxBytes })
  const filePaths = options.skipFilePaths ? [] : await window.api.ui.readClipboardFilePaths()
  const linkHtml = options.linkHtml ? await window.api.ui.readClipboardLinkHtml() : ''
  if (
    !shouldProbeClipboardPasteImage(options.imageProbe, text, filePaths, getRendererAppPlatform())
  ) {
    return { text, filePaths, linkHtml, hasImage: null }
  }
  try {
    // Why nullable: a browser without async clipboard access cannot answer, and null says unchecked.
    const hasImage = await window.api.ui.clipboardHasImage()
    return { text, filePaths, linkHtml, hasImage: hasImage ?? null }
  } catch (error) {
    // Text and files stay usable; the picture is simply unknown.
    return { text, filePaths, linkHtml, hasImage: null, imageProbeError: String(error) }
  }
}
