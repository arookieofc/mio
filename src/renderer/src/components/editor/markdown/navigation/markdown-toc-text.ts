import { isEcmaWhitespace as isMarkdownTocWhitespace } from '../../../../../../shared/text/ecma-whitespace'
import { foldWhitespace } from '../../../../../../shared/text/fold-whitespace'

const htmlEntitiesForToc = new Map([
  ['amp', '&'],
  ['apos', "'"],
  ['gt', '>'],
  ['lt', '<'],
  ['nbsp', ' '],
  ['quot', '"']
])

// Use the needed entities@6.0.1 behavior locally: TOC labels need common/numeric decoding without the full entity database.
function decodeTocHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, entity: string) => {
    const normalized = entity.toLowerCase()
    if (normalized.startsWith('#x')) {
      const codePoint = Number.parseInt(normalized.slice(2), 16)
      return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match
    }
    if (normalized.startsWith('#')) {
      const codePoint = Number.parseInt(normalized.slice(1), 10)
      return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match
    }
    return htmlEntitiesForToc.get(normalized) ?? match
  })
}

export function stripInlineMarkdownForToc(text: string): string {
  const stripped = decodeTocHtmlEntities(text)
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[*_`~]/g, '')
  return normalizeMarkdownTocTitle(stripped)
}

// Collapse display whitespace without another full-string regex pass over large pasted headings.
export function normalizeMarkdownTocTitle(value: string): string {
  return foldWhitespace(value, isMarkdownTocWhitespace)
}
