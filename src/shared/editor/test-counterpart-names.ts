const namingFamilies = ['javascript', 'go', 'python', 'ruby', 'rust', 'classFile', 'c'] as const
type NamingFamily = (typeof namingFamilies)[number]

const extensionsByFamily: Record<NamingFamily, readonly string[]> = {
  javascript: ['ts', 'tsx', 'js', 'jsx', 'mts', 'cts', 'mjs', 'cjs'],
  go: ['go'],
  python: ['py'],
  ruby: ['rb'],
  rust: ['rs'],
  classFile: ['java', 'kt', 'scala', 'groovy', 'cs', 'fs', 'vb', 'swift'],
  c: ['c', 'cc', 'cpp', 'cxx', 'h', 'hpp']
}

export type TestCounterpartName = {
  family: NamingFamily
  extension: string
  stem: string
}

export function parseTestCounterpartName(fileName: string): TestCounterpartName | null {
  const dot = fileName.lastIndexOf('.')
  if (dot < 1 || /\.d\.[mc]?ts$/u.test(fileName) || fileName === 'conftest.py') {
    return null
  }
  const extension = fileName.slice(dot + 1)
  for (const family of namingFamilies) {
    if (extensionsByFamily[family].includes(extension)) {
      return { family, extension, stem: fileName.slice(0, dot) }
    }
  }
  return null
}

type TestStemRule = { prefix: string; suffix: string }

const marker = (suffix: string, prefix = ''): TestStemRule => ({ prefix, suffix })
const testStemRules: Record<NamingFamily, readonly TestStemRule[]> = {
  javascript: [marker('.test'), marker('.spec')],
  go: [marker('_test')],
  python: [marker('', 'test_'), marker('_test')],
  ruby: [marker('_spec'), marker('_test')],
  rust: [marker('_test'), marker('_tests')],
  classFile: [marker('Test'), marker('Tests'), marker('', 'Test'), marker('IT'), marker('Spec')],
  c: [marker('_test'), marker('', 'test_'), marker('_unittest')]
}

export function testSubjectStems(name: TestCounterpartName): string[] {
  const { family, stem } = name
  return testStemRules[family].flatMap(({ prefix, suffix }) => {
    if (!stem.startsWith(prefix) || !stem.endsWith(suffix)) {
      return []
    }
    const subject = stem.slice(prefix.length, stem.length - suffix.length)
    if (
      !subject ||
      (family === 'classFile' && prefix === 'Test' && !/^[\p{Lu}\p{N}_]/u.test(subject))
    ) {
      return []
    }
    return [subject]
  })
}

export function testCounterpartFileNames(
  name: TestCounterpartName,
  direction: 'test' | 'source',
  className?: string
): string[] {
  const { family, extension, stem } = name
  const stems =
    className && className !== stem && family === 'classFile' ? [className, stem] : [stem]
  const markers = testStemRules[family]
  const desired =
    direction === 'source'
      ? stems.flatMap((base) => [...testSubjectStems({ ...name, stem: base }), base])
      : stems.flatMap((base) => [
          ...markers.map(({ prefix, suffix }) => prefix + base + suffix),
          base
        ])
  const extensions =
    family === 'javascript' || family === 'c'
      ? [extension, ...extensionsByFamily[family].filter((item) => item !== extension)]
      : [extension]
  return [...new Set(desired.flatMap((base) => extensions.map((ext) => `${base}.${ext}`)))]
}
