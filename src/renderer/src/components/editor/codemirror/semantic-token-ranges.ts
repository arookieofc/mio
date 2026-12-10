import type { Text } from '@codemirror/state'
import type { OpenIdeaSemanticTokens } from '../../../../../shared/rpc-contract/editor/openidea-document'

function semanticRole(type: string | undefined) {
  switch (type) {
    case 'class':
    case 'interface':
    case 'enum':
    case 'struct':
    case 'record':
    case 'type':
    case 'typeAlias':
    case 'typeParameter':
    case 'builtinType':
      return 'type'
    case 'function':
    case 'method':
    case 'member':
    case 'macro':
    case 'annotationMember':
      return 'function'
    case 'property':
    case 'recordComponent':
    case 'enumMember':
    case 'event':
      return 'property'
    case 'decorator':
    case 'attribute':
    case 'annotation':
      return 'annotation'
    case 'namespace':
    case 'parameter':
    case 'variable':
    case 'keyword':
    case 'string':
    case 'number':
    case 'comment':
    case 'regexp':
    case 'operator':
      return type
    case undefined:
    default:
      return undefined
  }
}

export type SemanticTokenRole = NonNullable<ReturnType<typeof semanticRole>>
export type SemanticTokenRange = {
  from: number
  to: number
  role: SemanticTokenRole
  deprecated: boolean
  staticMember: boolean
}

const TOKEN_FIELDS = 5

function firstTokenAt(data: readonly number[], line: number, column: number): number {
  let low = 0
  let high = data.length / TOKEN_FIELDS
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    const index = mid * TOKEN_FIELDS
    if (data[index] < line || (data[index] === line && data[index + 1] < column)) {
      low = mid + 1
    } else {
      high = mid
    }
  }
  return Math.max(0, low - 1) * TOKEN_FIELDS
}

function modifierBit(legend: readonly string[], name: string): number {
  const index = legend.indexOf(name)
  return index !== -1 && index < 32 ? 1 << index : 0
}

/** OpenIDEA sends source-ordered absolute coordinates. Visit only ranges the editor draws. */
export function semanticTokenRanges(
  doc: Text,
  tokens: OpenIdeaSemanticTokens,
  viewport: readonly { from: number; to: number }[]
): SemanticTokenRange[] {
  const { data, tokenTypes, tokenModifiers } = tokens
  if (
    !Array.isArray(data) ||
    data.length % TOKEN_FIELDS !== 0 ||
    !Array.isArray(tokenTypes) ||
    !Array.isArray(tokenModifiers)
  ) {
    return []
  }
  const deprecated = modifierBit(tokenModifiers, 'deprecated')
  const staticMember = modifierBit(tokenModifiers, 'static')
  const result: SemanticTokenRange[] = []
  for (const visible of viewport) {
    if (visible.to <= visible.from) {
      continue
    }
    let row = doc.lineAt(visible.from)
    const lastLine = doc.lineAt(visible.to).number - 1
    for (
      let i = firstTokenAt(data, row.number - 1, visible.from - row.from);
      i < data.length;
      i += TOKEN_FIELDS
    ) {
      const line = data[i]
      if (line > lastLine) {
        break
      }
      const column = data[i + 1]
      const length = data[i + 2]
      const role = semanticRole(tokenTypes[data[i + 3]])
      if (
        !role ||
        !Number.isInteger(line) ||
        line < row.number - 1 ||
        !Number.isInteger(column) ||
        column < 0 ||
        !Number.isInteger(length) ||
        length <= 0
      ) {
        continue
      }
      if (line !== row.number - 1) {
        row = doc.line(line + 1)
      }
      if (column + length > row.length) {
        continue
      }
      const start = row.from + column
      if (start >= visible.to) {
        break
      }
      const from = Math.max(start, visible.from)
      const to = Math.min(start + length, visible.to)
      if (from < to) {
        const bits = data[i + 4]
        result.push({
          from,
          to,
          role,
          deprecated: Boolean(bits & deprecated),
          staticMember: Boolean(bits & staticMember)
        })
      }
    }
  }
  return result
}
