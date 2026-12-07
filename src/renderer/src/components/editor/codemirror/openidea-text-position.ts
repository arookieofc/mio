import type { Text } from '@codemirror/state'
import type { OpenIdeaPosition } from '../../../../../shared/rpc-contract/editor/openidea-params'

export function openIdeaOffset(doc: Text, pos: OpenIdeaPosition): number | null {
  if (
    !Number.isInteger(pos?.line) ||
    pos.line < 0 ||
    pos.line >= doc.lines ||
    !Number.isInteger(pos.col) ||
    pos.col < 0
  ) {
    return null
  }
  const line = doc.line(pos.line + 1)
  return pos.col <= line.text.replace(/\r$/, '').length ? line.from + pos.col : null
}
