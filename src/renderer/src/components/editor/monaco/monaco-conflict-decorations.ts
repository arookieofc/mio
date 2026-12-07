import { forEachLine } from '../model-lifetime/buffer-text/text-line-offsets'

type ConflictBlock = {
  startLine: number
  baseLine?: number
  separatorLine: number
  endLine: number
}

export function findGitConflictBlocks(content: string): ConflictBlock[] {
  return parseGitConflictBlocks(content).map(({ startLine, baseLine, separatorLine, endLine }) => ({
    startLine,
    ...(baseLine === undefined ? {} : { baseLine }),
    separatorLine,
    endLine
  }))
}

export function getGitConflictMarkerLineLength(content: string, lineNumber: number): number {
  if (!Number.isInteger(lineNumber) || lineNumber < 1) {
    return 0
  }
  let foundLength = 0
  forEachLine(content, (lineStart, lineEnd, currentLineNumber) => {
    if (currentLineNumber !== lineNumber) {
      return
    }
    foundLength = lineEnd - lineStart
    return false
  })
  return foundLength
}

function parseGitConflictBlocks(content: string): ConflictBlock[] {
  const blocks: ConflictBlock[] = []
  let current: {
    startLine: number
    baseLine?: number
    separatorLine?: number
  } | null = null

  forEachLine(content, (lineStart, lineEnd, lineNumber) => {
    if (lineStartsWith(content, lineStart, lineEnd, '<<<<<<<')) {
      current = { startLine: lineNumber }
      return
    }

    if (!current) {
      return
    }

    if (lineStartsWith(content, lineStart, lineEnd, '|||||||')) {
      current.baseLine = lineNumber
      return
    }

    if (lineEquals(content, lineStart, lineEnd, '=======')) {
      current.separatorLine = lineNumber
      return
    }

    if (lineStartsWith(content, lineStart, lineEnd, '>>>>>>>')) {
      if (current.separatorLine) {
        blocks.push({
          startLine: current.startLine,
          baseLine: current.baseLine,
          separatorLine: current.separatorLine,
          endLine: lineNumber
        })
      }
      current = null
    }
  })

  return blocks
}

function lineStartsWith(
  content: string,
  lineStart: number,
  lineEnd: number,
  prefix: string
): boolean {
  return lineEnd - lineStart >= prefix.length && content.startsWith(prefix, lineStart)
}

function lineEquals(content: string, lineStart: number, lineEnd: number, value: string): boolean {
  return lineEnd - lineStart === value.length && content.startsWith(value, lineStart)
}
