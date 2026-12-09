import { memo } from 'react'
import { useHighlightedSyntax } from '@/lib/syntax-highlighting/use-highlighted-syntax'
import type { SyntaxLine } from '@/lib/syntax-highlighting/incremental-syntax-tokenizer'
import { SYNTAX_FONT_STYLE, type SyntaxToken } from '@/lib/syntax-highlighting/syntax-highlighter'

type TokenStyle = React.CSSProperties & Record<`--syntax-${string}`, string | undefined>

// Both themes ride on the token so a scheme change needs no re-tokenizing.
const COLORED_TOKEN_CLASS = 'text-(color:--syntax-light) dark:text-(color:--syntax-dark)'
const FORMATTED_TOKEN_CLASS =
  'text-(color:--syntax-light) dark:text-(color:--syntax-dark) [font-style:var(--syntax-light-font-style)] dark:[font-style:var(--syntax-dark-font-style)] [font-weight:var(--syntax-light-font-weight)] dark:[font-weight:var(--syntax-dark-font-weight)] [text-decoration-line:var(--syntax-light-decoration)] dark:[text-decoration-line:var(--syntax-dark-decoration)]'

function formatting(theme: 'light' | 'dark', fontStyle: number): TokenStyle {
  const decorations = [
    fontStyle & SYNTAX_FONT_STYLE.underline ? 'underline' : '',
    fontStyle & SYNTAX_FONT_STYLE.strikethrough ? 'line-through' : ''
  ].filter(Boolean)
  return {
    [`--syntax-${theme}-font-style`]: fontStyle & SYNTAX_FONT_STYLE.italic ? 'italic' : 'normal',
    [`--syntax-${theme}-font-weight`]: fontStyle & SYNTAX_FONT_STYLE.bold ? 'bold' : 'normal',
    [`--syntax-${theme}-decoration`]: decorations.join(' ') || 'none'
  }
}

function tokenStyle(token: SyntaxToken): TokenStyle {
  const colors: TokenStyle = { '--syntax-light': token.light, '--syntax-dark': token.dark }
  return token.lightFontStyle || token.darkFontStyle
    ? {
        ...colors,
        ...formatting('light', token.lightFontStyle),
        ...formatting('dark', token.darkFontStyle)
      }
    : colors
}

export function renderNativeChatSyntaxToken(
  token: SyntaxToken,
  key: number,
  changedClassName?: string
): React.ReactNode {
  const formatted = Boolean(token.lightFontStyle || token.darkFontStyle)
  const colored = Boolean(token.content.trim() && (token.light || token.dark || formatted))
  if (!colored && !changedClassName) {
    return token.content
  }
  const syntaxClassName = colored ? (formatted ? FORMATTED_TOKEN_CLASS : COLORED_TOKEN_CLASS) : ''
  return (
    <span
      key={key}
      className={changedClassName ? `${syntaxClassName} ${changedClassName}` : syntaxClassName}
      style={colored ? tokenStyle(token) : undefined}
    >
      {token.content}
    </span>
  )
}

const HighlightedLine = memo(function HighlightedLine({ line }: { line: SyntaxLine }) {
  return (
    <>
      {line.tokens.map((token) => renderNativeChatSyntaxToken(token, token.offset))}
      {line.ending}
    </>
  )
})

/** Colors `code` in place; its text is unchanged, so layout and copy match the plain fallback. */
export const NativeChatHighlightedCode = memo(function NativeChatHighlightedCode({
  code,
  language
}: {
  code: string
  language: string
}): React.ReactNode {
  const progress = useHighlightedSyntax(code, language)
  if (!progress) {
    return code
  }
  return (
    <>
      {progress.lines.map((line) => (
        <HighlightedLine key={line.start} line={line} />
      ))}
      {code.slice(progress.highlightedLength)}
    </>
  )
})
