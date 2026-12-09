import { expect, it } from 'vitest'
import { scanTextFields } from './scan-text-fields'

it('preserves field boundaries while stopping at field and character limits', () => {
  expect(scanTextFields('\ufeff α\t中文\u2003😀 trailing', 3)).toEqual(['α', '中文', '😀'])
  expect(scanTextFields('one\u200btwo\u0085three', 3)).toEqual(['one\u200btwo\u0085three'])
  expect(scanTextFields('  one two ', 2, 7)).toEqual(['one', 't'])
  expect(scanTextFields('one two', 0)).toEqual(['one'])
  expect(scanTextFields('one', 1, 0)).toEqual([])
  expect(scanTextFields('one/two/ignored', 2, undefined, 47)).toEqual(['one', 'two'])
  expect(scanTextFields('one/two three', 2)).toEqual(['one/two', 'three'])
})
