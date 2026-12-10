// Reads a PR description the way GitHub renders it, so checkers judge the text a reader
// sees instead of markup. Inline code is kept: it is visible, but it is not a link.
const LOC_START = '<!-- mio-pr-loc -->'
const LOC_END = '<!-- /mio-pr-loc -->'

function inlineCodeIndex(line) {
  const runs = []
  const endAt = new Int32Array(line.length)
  const closeAt = new Int32Array(line.length).fill(-1)
  const nextByLength = new Int32Array(line.length + 1).fill(-1)
  for (let i = 0; i < line.length;) {
    if (line[i] !== '`') {
      i += 1
      continue
    }
    const start = i
    while (line[i] === '`') {
      i += 1
    }
    runs.push(start)
    endAt[start] = i
  }
  // Index once: searching each unmatched run's suffix would be quadratic.
  for (let i = runs.length - 1; i >= 0; i -= 1) {
    const start = runs[i]
    const length = endAt[start] - start
    closeAt[start] = nextByLength[length]
    nextByLength[length] = start
  }
  return { endAt, closeAt }
}

function codeLinePrefix(line) {
  let i = 0
  let columns = 0
  while (line[i] === ' ' || line[i] === '\t') {
    columns += line[i] === '\t' ? 4 - (columns % 4) : 1
    i += 1
    if (columns >= 4) {
      return { indented: true }
    }
  }
  const char = line[i]
  if (char !== '`' && char !== '~') {
    return { indented: false }
  }
  const start = i
  while (line[i] === char) {
    i += 1
  }
  return { indented: false, char, length: i - start, tail: line.slice(i) }
}

function* visibleLineSegments(body) {
  let hidden
  let fence
  for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
    const prefix = codeLinePrefix(line)
    if (fence) {
      if (
        !prefix.indented &&
        prefix.char === fence.char &&
        prefix.length >= fence.length &&
        /^[ \t]*$/.test(prefix.tail)
      ) {
        fence = undefined
      }
      continue
    }
    if (!hidden) {
      if (prefix.indented) {
        continue
      }
      if (prefix.length >= 3 && (prefix.char !== '`' || !prefix.tail.includes('`'))) {
        fence = prefix
        continue
      }
    }
    const code = line.includes('`') ? inlineCodeIndex(line) : undefined
    const chunks = []
    const plainChunks = []
    for (let i = 0; i < line.length;) {
      if (hidden) {
        const closer = hidden === 'loc' ? LOC_END : '-->'
        if (line.startsWith(closer, i)) {
          i += closer.length
          hidden = undefined
        } else {
          i += 1
        }
      } else if (code && code.endAt[i] > 0) {
        const end = code.closeAt[i] < 0 ? code.endAt[i] : code.endAt[code.closeAt[i]]
        chunks.push(line.slice(i, end))
        plainChunks.push(' ')
        i = end
      } else if (line.startsWith(LOC_START, i)) {
        chunks.push(' ')
        plainChunks.push(' ')
        i += LOC_START.length
        hidden = 'loc'
      } else if (line.startsWith('<!--', i)) {
        chunks.push(' ')
        plainChunks.push(' ')
        i += 4
        hidden = 'comment'
      } else {
        chunks.push(line[i])
        plainChunks.push(line[i])
        i += 1
      }
    }
    yield { text: chunks.join(''), withoutLiterals: plainChunks.join('') }
  }
}

/**
 * Description text outside fenced blocks, indented code, HTML comments and the generated LoC
 * block. Inline code stays in. `literals` lists each line's inline code verbatim.
 */
export function* visibleDescriptionLines(body) {
  for (const line of visibleLineSegments(body)) {
    yield line.text
  }
}

/** Same lines, each with a second copy where inline code is blanked out. */
export function visibleDescriptionLinePairs(body) {
  return visibleLineSegments(body)
}
