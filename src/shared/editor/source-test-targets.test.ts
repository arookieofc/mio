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
