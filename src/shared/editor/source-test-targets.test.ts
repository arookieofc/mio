import { expect, test } from 'vitest'
import { findSourceTestTargets, sourceTestLanguage } from './source-test-targets'

test('only a top-level Go test with the testing package signature is runnable', () => {
  const source = [
    'package subject',
    'import (',
    '  t "testing"',
    '  "other/package"',
    ')',
    'func TestValid(tb *t.T) {}',
    'func Testhelper(tb *t.T) {}',
    'func TestResult(tb *t.T) bool { return true }',
    'func (s Subject) TestMethod(tb *t.T) {}',
    'func TestWrongType(tb *pkg.T) {}',
    'var sample = `func TestString(tb *t.T) {}`'
  ].join('\n')
  const [target, ...others] = findSourceTestTargets('go', source)
  expect(others).toEqual([])
  expect(source.slice(target.from, target.to)).toBe('func TestValid(tb *t.T) {}')
  expect(target.name).toBe('TestValid')
  expect(sourceTestLanguage('C:\\project\\example_test.go')).toBe('go')
  expect(sourceTestLanguage('project/sample.go')).toBeNull()
})

test('pytest node names follow the class hierarchy and exclude ambiguous or local definitions', () => {
  const source = [
    '@pytest.mark.parametrize("n", [1, 2])',
    'def test_standalone(n):',
    '    def test_local():',
    '        pass',
    'class TestOuter:',
    '    class TestInner:',
    '        def test_nested(self):',
    '            pass',
    'def test_duplicate():',
    '    pass',
    'def test_duplicate():',
    '    pass'
  ].join('\n')
  expect(findSourceTestTargets('pytest', source).map((target) => target.name)).toEqual([
    'test_standalone',
    'TestOuter::TestInner::test_nested'
  ])
})

test('JS source tests resolve static full names and reject ambiguous or computed declarations', () => {
  const source = [
    "import { describe as group, test as check } from 'vitest'",
    "import { it } from 'custom-library'",
    "import type { test as typeOnly } from '@jest/globals'",
    "group('math', () => {",
    "  check('adds \\u03b1 [x]', () => {})",
    '  check(`calculates literals`, () => {})',
    '  check(`computed ${value}`, () => {})',
    "  check.each(values)('case %s', () => {})",
    "  it('foreign', () => {})",
    "  typeOnly('not a runtime import', () => {})",
    "  check('ambiguous', () => {})",
    "  group('ambiguous', () => {})",
    '})',
    "const { test: nodeTest } = require('node:test')",
    "nodeTest('uses CommonJS', () => {})"
  ].join('\n')
  expect(
    findSourceTestTargets('typescript', source).map(({ name, ...target }) => [
      name,
      'runner' in target ? target.runner : null
    ])
  ).toEqual([
    ['math adds α [x]', 'vitest'],
    ['math calculates literals', 'vitest'],
    ['uses CommonJS', 'node-test']
  ])
  expect(sourceTestLanguage('C:\\project\\__tests__\\component.tsx')).toBe('tsx')
  expect(sourceTestLanguage('src/feature.test.mjs')).toBe('javascript')
  expect(sourceTestLanguage('src/component.tsx')).toBeNull()
})
