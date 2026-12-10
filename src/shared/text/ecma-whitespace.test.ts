import { describe, expect, it } from 'vitest'
import { isEcmaWhitespace } from './ecma-whitespace'

describe('isEcmaWhitespace', () => {
  it('matches ECMAScript whitespace for every UTF-16 code unit', () => {
    const mismatches: number[] = []
    for (let code = 0; code <= 0xffff; code += 1) {
      if (isEcmaWhitespace(code) !== /^\s$/u.test(String.fromCharCode(code))) {
        mismatches.push(code)
      }
    }
    expect(mismatches).toEqual([])
  })

  it('rejects out-of-range values and missing-character sentinels', () => {
    for (const code of [
      Number.NaN,
      -1,
      0x10000,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY
    ]) {
      expect(isEcmaWhitespace(code)).toBe(false)
    }
  })

  it('does not classify invisible non-whitespace as whitespace', () => {
    for (const code of [0x85, 0x180e, 0x200b, 0x2060]) {
      expect(isEcmaWhitespace(code)).toBe(false)
    }
  })
})
