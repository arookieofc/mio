export type NativeChatReasoningHeading = {
  /** Position in the full document's heading order; the disclosure offsets its jump targets. */
  headingIndex: number
  level: 1 | 2 | 3 | 4 | 5 | 6
  text: string
}

export type NativeChatReasoningSummary = {
  headings: NativeChatReasoningHeading[]
  /** Numbered list items, used as a quiet step count when the thought has no headings. */
  numberedSteps: number
  /** True when fences were skipped, so a heading-looking line inside code never becomes a pill. */
  skipsCode: boolean
}

const HEADING_RE = /^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/
const NUMBERED_STEP_RE = /^ {0,3}\d{1,9}[.)][ \t]+\S/
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/
const MAX_HEADING_LENGTH = 90

function cleanHeadingText(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_~`]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_HEADING_LENGTH)
}

function headingLevel(hashes: string): NativeChatReasoningHeading['level'] | null {
  switch (hashes.length) {
    case 1:
      return 1
    case 2:
      return 2
    case 3:
      return 3
    case 4:
      return 4
    case 5:
      return 5
    case 6:
      return 6
    default:
      return null
  }
}

/**
 * Extract the outline of a reasoning block: ATX headings outside fenced code and the count of
 * numbered steps. Pure and order-preserving so a quick-jump pill index matches the rendered DOM.
 */
export function summarizeNativeChatReasoning(markdown: string): NativeChatReasoningSummary {
  const headings: NativeChatReasoningHeading[] = []
  let numberedSteps = 0
  let skipsCode = false
  let fence: string | null = null
  if (!markdown.trim()) {
    return { headings, numberedSteps, skipsCode }
  }
  for (const line of markdown.split('\n')) {
    const fenceMatch = FENCE_RE.exec(line)
    if (fenceMatch) {
      const marker = fenceMatch[1]
      if (fence === null) {
        fence = marker
        skipsCode = true
      } else if (marker[0] === fence[0] && marker.length >= fence.length) {
        fence = null
      }
      continue
    }
    if (fence !== null) {
      continue
    }
    const headingMatch = HEADING_RE.exec(line)
    if (headingMatch) {
      const text = cleanHeadingText(headingMatch[2])
      const level = headingLevel(headingMatch[1])
      if (text && level !== null) {
        headings.push({
          headingIndex: headings.length,
          level,
          text
        })
      }
      continue
    }
    if (NUMBERED_STEP_RE.test(line)) {
      numberedSteps += 1
    }
  }
  return { headings, numberedSteps, skipsCode }
}
