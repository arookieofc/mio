const TOKEN_CHARACTER = /[A-Za-z0-9_-]/

type PrefixedTokenLink = {
  token: string
  startIndex: number
  endIndex: number
}

export function extractPrefixedTokenLinks(
  lineText: string,
  prefix: string,
  maxBodyLength: number
): PrefixedTokenLink[] {
  const links: PrefixedTokenLink[] = []
  let searchStart = 0
  while (searchStart < lineText.length) {
    const startIndex = lineText.indexOf(prefix, searchStart)
    if (startIndex === -1) {
      break
    }
    const bodyStart = startIndex + prefix.length
    let endIndex = bodyStart
    while (endIndex < lineText.length && TOKEN_CHARACTER.test(lineText[endIndex])) {
      endIndex += 1
    }
    searchStart = Math.max(endIndex, bodyStart + 1)
    const bodyLength = endIndex - bodyStart
    if (
      bodyLength === 0 ||
      bodyLength > maxBodyLength ||
      TOKEN_CHARACTER.test(lineText[startIndex - 1] ?? '')
    ) {
      continue
    }
    links.push({ token: lineText.slice(startIndex, endIndex), startIndex, endIndex })
  }
  return links
}
