import { isEcmaWhitespace } from './ecma-whitespace'

export function scanTextFields(
  text: string,
  maxFields: number,
  maxChars = text.length,
  extraSeparator?: number
): string[] {
  const fields: string[] = []
  const scanLimit = Math.min(text.length, maxChars)
  let tokenStart = -1
  for (let index = 0; index <= scanLimit; index += 1) {
    const code = text.charCodeAt(index)
    if (index !== scanLimit && code !== extraSeparator && !isEcmaWhitespace(code)) {
      if (tokenStart === -1) {
        tokenStart = index
      }
      continue
    }
    if (tokenStart !== -1) {
      fields.push(text.slice(tokenStart, index))
      tokenStart = -1
      if (fields.length >= maxFields) {
        break
      }
    }
  }
  return fields
}
