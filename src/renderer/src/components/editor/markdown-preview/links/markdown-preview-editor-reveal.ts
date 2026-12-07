export {
  cancelTrackedAnimationFrames as cancelMarkdownPreviewEditorRevealFrames,
  requestTrackedAnimationFrame as requestMarkdownPreviewEditorRevealFrame
} from '../../../../lib/animation/tracked-animation-frames'

export function parseMarkdownPreviewLineTarget(
  hash: string
): { line: number; column?: number } | null {
  if (!hash) {
    return null
  }
  const trimmed = hash.startsWith('#') ? hash.slice(1) : hash
  const match = /^L(\d+)(?:C(\d+))?$/i.exec(trimmed)
  if (!match) {
    return null
  }
  return { line: Number(match[1]), column: match[2] ? Number(match[2]) : undefined }
}
