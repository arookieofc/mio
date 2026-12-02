const HUNK_HEADER_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/

type HunkRange = { nextLine: number; lastLine: number }

function parseHunkRange(start: string, count = '1'): HunkRange | undefined {
  const nextLine = Number(start)
  const lastLine = nextLine + (Number(count) - 1)
  if (nextLine > 0 && lastLine >= nextLine && Number.isSafeInteger(lastLine)) {
    return { nextLine, lastLine }
  }
  return undefined
}

function advanceHunkRange(
  range: HunkRange | undefined,
  lineNumbers: number[],
  isMarked: boolean
): void {
  if (!range || range.nextLine > range.lastLine) {
    return
  }
  if (isMarked) {
    lineNumbers.push(range.nextLine)
  }
  range.nextLine++
}

export function getPRReviewCommentLineNumbersBySideFromPatch(patch: string | undefined): {
  left: number[]
  right: number[]
} {
  const left: number[] = []
  const right: number[] = []
  let oldRange: HunkRange | undefined
  let newRange: HunkRange | undefined

  for (const line of patch?.split(/\r?\n/) ?? []) {
    const hunk = HUNK_HEADER_RE.exec(line)
    if (hunk) {
      const [, oldStart, oldCount, newStart, newCount] = hunk
      oldRange = parseHunkRange(oldStart, oldCount)
      newRange = parseHunkRange(newStart, newCount)
      continue
    }

    const marker = line[0]
    if (marker === '\\') {
      continue
    }
    const isMarked = marker !== undefined
    if (isMarked && marker !== ' ' && marker !== '-' && marker !== '+') {
      oldRange = undefined
      newRange = undefined
      continue
    }

    // Prefixless blank context advances offsets without adding a review target.
    if (marker !== '+') {
      advanceHunkRange(oldRange, left, isMarked)
    }
    if (marker !== '-') {
      advanceHunkRange(newRange, right, isMarked)
    }
  }

  return { left, right }
}

export function getPRReviewCommentLineNumbersFromPatch(patch: string | undefined): number[] {
  return getPRReviewCommentLineNumbersBySideFromPatch(patch).right
}
