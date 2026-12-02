import type { Nodes, Root, Text } from 'mdast'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { linkGitHubReferences } from '../../../../../shared/github/markdown/github-reference-links'
import { GITHUB_READING_TRANSLATION_LIMITS as limits } from '../../../../../shared/github/reading-translation'
import {
  FILE_SECTION_START,
  isFileHeaderPair
} from '../../../../../shared/native-chat/tools/native-chat-diff'
import { mergeTerminalFileLinkRanges } from '../../../../../shared/terminal/links/terminal-file-link-detection-ranges'
import { extractTerminalFileLinkReadings } from '../../../../../shared/terminal/links/terminal-links'
import { findProseUrlEnd } from '../../../../../shared/text/prose-url-boundary'
import { commentMarkdownRemarkPlugins } from '../../comment-markdown/comment-markdown-remark-plugins'

const parser = unified().use(remarkParse).use(commentMarkdownRemarkPlugins)
const MAX_SEGMENT_LENGTH = limits.maxSegmentChars
const OVERSIZED_WORD = new RegExp(String.raw`(?<!\S)\S{${MAX_SEGMENT_LENGTH + 1},}`, 'gu')
const INLINE_CODE_PLACEHOLDER = '⟦CODE⟧'
const LINE_ENDING = /\r\n|[\r\n]/g
const CONTINUATION_PREFIX = /^(?:[ \t]*>[ \t]?)*[ \t]*/
const PROSE_LETTER = /\p{L}/u
const INLINE_LITERAL =
  /\{\{[\w.-]+\}\}|\$?\{[a-zA-Z_][\w.-]*\}|⟦[^⟦⟧]*⟧|[⟦⟧]|\[![a-zA-Z]+\]|\\[!-/:-@[-`{-~]|&(?:#[0-9]{1,7}|#[xX][\da-fA-F]{1,6}|[a-zA-Z][a-zA-Z\d]{1,31});|(?<![\w@])@[\w-]+(?:\/[\w-]+)?|(?<![\w./-])[\w.-]+\/[\w.-]+#\d+\b|#\d+\b|(?<![\w:]):[a-z\d_+-]+:|\b[\da-f]{7,40}\b|(?<!\w)\$[A-Z_][A-Z_\d]*\b|(?<![\w.])[A-Za-z_]\w*(?:\.\w+)*\([^()\r\n]*\)|(?<![\w-])--[a-zA-Z][\w-]*(?:=[^\s,;]+)?/g
const URL_START = /\b(?:[a-z][a-z\d+.-]*:\/\/|(?:mailto|file|tel|data):|www\.)/gi
const SHELL_COMMAND =
  /(?<![\w./@\\-])(?:git[ \t]+(?:add|apply|bisect|branch|checkout|cherry-pick|clone|commit|diff|fetch|grep|init|log|merge|mv|pull|push|rebase|remote|reset|restore|revert|rm|show|stash|status|switch|tag|worktree)\b|(?:npm|pnpm|yarn|npx|bun|pip|pipx|cargo|docker|kubectl|gh|curl|wget|node|python3?|pytest|make|sudo|ssh|rsync|grep|cd|ls|cp|mv|rm|mkdir|rmdir|chmod|chown|systemctl|bash|zsh|pwsh|powershell|cmake)[ \t]+(?=[-\w./~"'\\])|(?:cat|touch)[ \t]+(?=[A-Za-z]:?[\\/]|[-~./"'\\]|\w+\.)|go[ \t]+(?:build|fmt|get|install|mod|run|test|vet)\b)/g
const SHELL_PROMPT = /^(?:\$\s|PS [^>]*>\s)/
const COMMAND_END = /[ \t]+(?:and|then|to|for|before|after|when|if)\b|[.!?,;](?=\s|$)|[ \t]+[—–]/
const CODE_LINE =
  /^(?:(?:const|let|var|return|throw|import|export|function|class|def|from)\s.+[;={}()]|[\w.]+\s*=(?!=)\s*\S|[\w.]+\([^)]*\);?$|[{}[\]();]+$)/
const HUNK_HEADER = /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/
const VOID_HTML_TAG = /^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i
const SPLIT_BOUNDARY =
  /\s+|[。！？；]|(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])|$/gu
const MARKDOWN_PUNCTUATION = /[\\`*_[\]<>~$|&#]|^[+=-]|!$|(?<=^\d{1,9})[.)](?=\s|$)/g
const INVALID_TRANSLATION_CHAR = /[\p{Cc}\p{Cs}\u2028\u2029]/u

type Span = { start: number; end: number; text: string; inlineCode?: string }
type Range = [start: number, end: number]

function protectedDiffLines(source: string): Set<number> {
  const lines = source.split(LINE_ENDING)
  const protectedLines = new Set<number>()
  let inDiff = false
  let inHunk = false
  for (const [index, line] of lines.entries()) {
    if (line.startsWith('diff --git ') || isFileHeaderPair(lines, index)) {
      inDiff = true
      inHunk = false
    } else if (HUNK_HEADER.test(line)) {
      inDiff = true
      inHunk = true
    } else if (
      !line.startsWith('+++ ') &&
      !FILE_SECTION_START.test(line) &&
      !(inHunk && /^(?:[-+ ]|\\ No newline )/.test(line))
    ) {
      inDiff = false
      inHunk = false
    }
    if (inDiff) {
      protectedLines.add(index + 1)
    }
  }
  return protectedLines
}

function protectedInlineRanges(text: string): Range[] {
  const protectedRanges: Range[] = []
  for (const { 0: literal, index } of text.matchAll(INLINE_LITERAL)) {
    protectedRanges.push([index, index + literal.length])
  }
  for (const { 0: prefix, index } of text.matchAll(URL_START)) {
    const tail = text.slice(index + prefix.length)
    const end = findProseUrlEnd(tail)
    const body = (end < 0 ? tail : tail.slice(0, end)).replace(/[.,;!?)}\]]+$/, '')
    if (body) {
      protectedRanges.push([index, index + prefix.length + body.length])
    }
  }
  for (const { 0: command, index } of text.matchAll(SHELL_COMMAND)) {
    const tail = text.slice(index + command.length)
    const end = tail.search(COMMAND_END)
    protectedRanges.push([index, end < 0 ? text.length : index + command.length + end])
  }
  // Keep source offsets while avoiding repeated path scans over oversized tokens.
  const pathText = text.replace(OVERSIZED_WORD, (word) => ' '.repeat(word.length))
  const { links, guesses } = extractTerminalFileLinkReadings(pathText)
  for (const path of links) {
    protectedRanges.push([path.startIndex, path.endIndex])
  }
  for (const path of [...links, ...guesses]) {
    const quote = text[path.startIndex - 1]
    if ((quote === '"' || quote === "'") && text[path.endIndex] === quote) {
      protectedRanges.push([path.startIndex - 1, path.endIndex + 1])
    }
  }
  return mergeTerminalFileLinkRanges(protectedRanges)
}

function appendSpan(text: string, offset: number, spans: Span[]): void {
  const trimmed = text.trim()
  if (trimmed && PROSE_LETTER.test(trimmed)) {
    const start = offset + text.length - text.trimStart().length
    spans.push({ start, end: start + trimmed.length, text: trimmed })
  }
}

function appendProse(text: string, offset: number, spans: Span[]): void {
  if (text.length <= MAX_SEGMENT_LENGTH) {
    appendSpan(text, offset, spans)
    return
  }

  let start = 0
  let lastBreak = 0
  for (const { 0: separator, index } of text.matchAll(SPLIT_BOUNDARY)) {
    const after = index + separator.length
    const boundary = separator.trim() ? after : index
    if (boundary - start > MAX_SEGMENT_LENGTH) {
      appendSpan(text.slice(start, lastBreak), offset + start, spans)
      start = boundary - lastBreak > MAX_SEGMENT_LENGTH ? after : lastBreak
    }
    if (after - start > MAX_SEGMENT_LENGTH) {
      appendSpan(text.slice(start, boundary), offset + start, spans)
      start = after
    }
    lastBreak = after
  }
  appendSpan(text.slice(start), offset + start, spans)
}

function collectLine(line: string, offset: number, spans: Span[]): void {
  if (!PROSE_LETTER.test(line) || SHELL_PROMPT.test(line) || CODE_LINE.test(line)) {
    return
  }
  let cursor = 0
  for (const [start, end] of protectedInlineRanges(line)) {
    appendProse(line.slice(cursor, start), offset + cursor, spans)
    cursor = end
  }
  appendProse(line.slice(cursor), offset + cursor, spans)
}

function collectText(node: Text, source: string, diffs: ReadonlySet<number>, spans: Span[]): void {
  const position = node.position
  const offset = position?.start.offset
  const end = position?.end.offset
  if (offset === undefined || end === undefined || !position) {
    return
  }
  const raw = source.slice(offset, end)
  let lineStart = 0
  let lineNumber = position.start.line
  for (const { 0: ending, index } of raw.matchAll(/\r\n|[\r\n]|$/g)) {
    if (!diffs.has(lineNumber)) {
      const line = raw.slice(lineStart, index)
      const prose = lineStart === 0 ? line : line.replace(CONTINUATION_PREFIX, '')
      collectLine(prose, offset + index - prose.length, spans)
    }
    lineStart = index + ending.length
    lineNumber += 1
  }
}

function trackInlineHtml(value: string, tags: string[]): void {
  const match = /^<(\/?)([a-z][\w:-]*)(?=[\s/>])/i.exec(value)
  if (!match || VOID_HTML_TAG.test(match[2])) {
    return
  }
  const tag = match[2].toLowerCase()
  const opening = tags.lastIndexOf(tag)
  if (!match[1]) {
    tags.push(tag)
  } else if (opening !== -1) {
    tags.length = opening
  }
}

function collectSpans(tree: Root, source: string, diffs: ReadonlySet<number>): Span[] {
  const spans: Span[] = []
  const inlineCodes: Range[] = []
  function visit(node: Nodes, tags?: string[]): void {
    const start = node.position?.start.offset
    if (
      (node.type === 'link' && source[start ?? -1] !== '[') ||
      (node.type === 'linkReference' && node.referenceType !== 'full')
    ) {
      return
    }
    if (node.type === 'text' && !tags?.length) {
      collectText(node, source, diffs, spans)
    } else if (node.type === 'inlineCode' && !tags?.length && node.position) {
      const end = node.position.end.offset
      if (
        start !== undefined &&
        end !== undefined &&
        node.position.start.line === node.position.end.line
      ) {
        inlineCodes.push([start, end])
      }
    } else if (node.type === 'html' && tags) {
      trackInlineHtml(node.value, tags)
    } else if ('children' in node) {
      const inlineTags =
        node.type === 'paragraph' || node.type === 'heading' || node.type === 'tableCell'
          ? []
          : tags
      node.children.forEach((child) => visit(child, inlineTags))
    }
  }
  visit(tree)
  return joinAcrossInlineCode(source, spans, inlineCodes)
}

function joinAcrossInlineCode(source: string, spans: Span[], codes: Range[]): Span[] {
  const joined: Span[] = []
  let codeIndex = 0
  for (let index = 0; index < spans.length; index += 1) {
    const before = spans[index]
    const after = spans[index + 1]
    while (codes[codeIndex]?.[0] < before.end) {
      codeIndex += 1
    }
    const code = codes[codeIndex]
    if (code && after && code[1] <= after.start) {
      const left = source.slice(before.end, code[0])
      const right = source.slice(code[1], after.start)
      const text = before.text + left + INLINE_CODE_PLACEHOLDER + right + after.text
      if (/^[ \t]*$/.test(left) && /^[ \t]*$/.test(right) && text.length <= MAX_SEGMENT_LENGTH) {
        joined.push({
          start: before.start,
          end: after.end,
          text,
          inlineCode: source.slice(...code)
        })
        index += 1
        continue
      }
    }
    joined.push(before)
  }
  return joined
}

function escapeTranslation(value: string): string {
  return value.replace(MARKDOWN_PUNCTUATION, (char) => `&#${char.charCodeAt(0)};`)
}

function markdownStructure(tree: Root, source: string): string {
  const rendered = parser.runSync(tree, source)
  linkGitHubReferences(rendered, { owner: 'owner', repo: 'repo' })
  return JSON.stringify(rendered, (key, value: unknown) => {
    if (key === 'position') {
      return undefined
    }
    if (key === 'children' && Array.isArray(value)) {
      // An inline code placeholder can change sides within the same prose container.
      return value.filter((child: Nodes) => child.type !== 'text')
    }
    return value
  })
}

function restoreSpan(span: Span, translation: string): string {
  const pieces = translation.split(INLINE_CODE_PLACEHOLDER)
  const prose = pieces.join('')
  if (
    pieces.length !== (span.inlineCode ? 2 : 1) ||
    /[⟦⟧]/.test(prose) ||
    !PROSE_LETTER.test(prose)
  ) {
    throw new Error('Invalid reading translation')
  }
  return pieces.map(escapeTranslation).join(span.inlineCode ?? '')
}

/** Segments are ordered, single-line prose spans. Restore returns Markdown or throws atomically. */
export function prepareReadingMarkdown(source: string): {
  segments: string[]
  restore(translations: readonly unknown[]): string
} {
  const tree = parser.parse(source)
  const spans = collectSpans(tree, source, protectedDiffLines(source))
  let sourceStructure: string | undefined
  return {
    segments: spans.map((span) => span.text),
    restore(translations) {
      if (!Array.isArray(translations) || translations.length !== spans.length) {
        throw new Error('Incomplete reading translation')
      }
      const parts: string[] = []
      let cursor = 0
      for (const [index, span] of spans.entries()) {
        const translation = translations[index]
        if (
          typeof translation !== 'string' ||
          translation.length > 3 * MAX_SEGMENT_LENGTH ||
          (translation !== span.text && INVALID_TRANSLATION_CHAR.test(translation))
        ) {
          throw new Error('Invalid reading translation')
        }
        if (translation.trim() !== span.text) {
          parts.push(source.slice(cursor, span.start), restoreSpan(span, translation.trim()))
          cursor = span.end
        }
      }
      if (cursor === 0) {
        return source
      }
      const restored = parts.join('') + source.slice(cursor)
      sourceStructure ??= markdownStructure(tree, source)
      if (sourceStructure !== markdownStructure(parser.parse(restored), restored)) {
        throw new Error('Reading translation changed Markdown structure')
      }
      return restored
    }
  }
}
