import { describe, expect, it } from 'vitest'
import { prepareReadingMarkdown } from './markdown'

describe('prepareReadingMarkdown', () => {
  it('replaces only prose in source order and preserves authored Markdown byte for byte', () => {
    const source = [
      '# Release notes',
      '',
      '> [!NOTE]',
      '> Keep `npm ci` and **read this**.',
      '> Continue here.',
      '',
      '- [x] Read [the guide](<./doc.md> "Keep title") and [the review][r].',
      '- [ ] See [r] and ![Original alt](./before.png).',
      '',
      '| Step | Result |',
      '| :--- | -----: |',
      '| Run checks | All good |',
      '',
      '[r]: https://example.com/pr "Reference title"',
      '',
      '```diff',
      '-Do not translate',
      '+Keep this line',
      '```',
      '',
      'Before <kbd>Ctrl+C</kbd> after <br> next.',
      '<!-- Keep this comment -->'
    ].join('\r\n')
    const prepared = prepareReadingMarkdown(source)
    expect(prepared.segments).toEqual([
      'Release notes',
      'Keep ⟦CODE⟧ and',
      'read this',
      'Continue here.',
      'Read',
      'the guide',
      'and',
      'the review',
      'See',
      'and',
      'Step',
      'Result',
      'Run checks',
      'All good',
      'Before',
      'after',
      'next.'
    ])
    const translated = [
      '发行说明',
      '保留 ⟦CODE⟧ 并',
      '阅读这里',
      '继续。',
      '阅读',
      '指南',
      '和',
      '审查',
      '查看',
      '与',
      '步骤',
      '结果',
      '运行检查',
      '全部通过',
      '之前',
      '之后',
      '接下来。'
    ]
    const expected = [
      '# 发行说明',
      '',
      '> [!NOTE]',
      '> 保留 `npm ci` 并 **阅读这里**.',
      '> 继续。',
      '',
      '- [x] 阅读 [指南](<./doc.md> "Keep title") 和 [审查][r].',
      '- [ ] 查看 [r] 与 ![Original alt](./before.png).',
      '',
      '| 步骤 | 结果 |',
      '| :--- | -----: |',
      '| 运行检查 | 全部通过 |',
      '',
      '[r]: https://example.com/pr "Reference title"',
      '',
      '```diff',
      '-Do not translate',
      '+Keep this line',
      '```',
      '',
      '之前 <kbd>Ctrl+C</kbd> 之后 <br> 接下来。',
      '<!-- Keep this comment -->'
    ].join('\r\n')
    expect(prepared.restore(prepared.segments)).toBe(source)
    expect(prepared.restore(translated)).toBe(expected)
    expect(prepared.restore(translated)).toBe(expected)
  })

  it('keeps bare technical text, code, and unformatted patches in place', () => {
    const source = [
      'Ask @octocat or @orca/team about #42 and owner/repo#99.',
      'Open src/ui/main.ts:14, README.md and "C:\\Program Files\\Orca\\settings.json".',
      'Run git status and then retry.',
      'Keep {retry_count} unchanged.',
      '$ npm ci',
      'const status = read();',
      'See https://example.com/read and <mailto:team@example.com> for details.',
      '',
      'Before the patch.',
      'diff --git a/file b/file',
      'index 8177aa0..939ff13 100644',
      '--- a/file',
      '+++ b/file',
      '@@ -1,2 +1,2 @@',
      '-Old sentence',
      '+New sentence',
      ' unchanged context',
      '\\ No newline at end of file',
      'After the patch.'
    ].join('\n')
    const prepared = prepareReadingMarkdown(source)
    expect(prepared.segments).toEqual([
      'Ask',
      'or',
      'about',
      'and',
      'Open',
      'and',
      'Run',
      'and then retry.',
      'Keep',
      'unchanged.',
      'See',
      'and',
      'for details.',
      'Before the patch.',
      'After the patch.'
    ])
    expect(
      prepared.restore([
        '询问',
        '或',
        '关于',
        '与',
        '打开',
        '和',
        '运行',
        '然后重试。',
        '保留',
        '的原值。',
        '参见',
        '与',
        '以了解详情。',
        '补丁之前。',
        '补丁之后。'
      ])
    ).toBe(
      [
        '询问 @octocat 或 @orca/team 关于 #42 与 owner/repo#99.',
        '打开 src/ui/main.ts:14, README.md 和 "C:\\Program Files\\Orca\\settings.json".',
        '运行 git status 然后重试。',
        '保留 {retry_count} 的原值。',
        '$ npm ci',
        'const status = read();',
        '参见 https://example.com/read 与 <mailto:team@example.com> 以了解详情。',
        '',
        '补丁之前。',
        'diff --git a/file b/file',
        'index 8177aa0..939ff13 100644',
        '--- a/file',
        '+++ b/file',
        '@@ -1,2 +1,2 @@',
        '-Old sentence',
        '+New sentence',
        ' unchanged context',
        '\\ No newline at end of file',
        '补丁之后。'
      ].join('\n')
    )
  })

  it('keeps source-language echoes and documents without prose intact', () => {
    const code = '    print("Keep")\n\n`git status` @octocat #42 ./src/run.sh\n'
    const preparedCode = prepareReadingMarkdown(code)
    expect(preparedCode.segments).toEqual([])
    expect(preparedCode.restore([])).toBe(code)

    const mixed = '**Café** &amp; 茶  \n続ける。'
    const prepared = prepareReadingMarkdown(mixed)
    expect(prepared.segments).toEqual(['Café', '茶', '続ける。'])
    expect(prepared.restore(['Café', '茶', '続ける。'])).toBe(mixed)
    expect(prepared.restore(['Café', '茶', '继续。'])).toBe('**Café** &amp; 茶  \n继续。')
  })

  it('lets Chinese move an inline command after the approval condition', () => {
    const source = 'Run `pnpm check` after the review is approved.'
    const prepared = prepareReadingMarkdown(source)
    expect(prepared.segments).toEqual(['Run ⟦CODE⟧ after the review is approved.'])
    expect(prepared.restore(['审查通过后，再运行 ⟦CODE⟧。'])).toBe(
      '审查通过后，再运行 `pnpm check`。'
    )
    expect(prepared.restore(['Run ⟦CODE⟧ after the review is approved.'])).toBe(source)
    expect(() => prepared.restore(['审查通过后再运行检查。'])).toThrow(
      'Invalid reading translation'
    )
    expect(() => prepared.restore(['运行 ⟦CODE⟧ 和 ⟦CODE⟧。'])).toThrow(
      'Invalid reading translation'
    )
    expect(() => prepared.restore(['审查通过后，运行 ⟦代码⟧。'])).toThrow(
      'Invalid reading translation'
    )
    expect(() => prepared.restore(['运行 ⟦CODE⟧，参见 https://example.com'])).toThrow(
      'Reading translation changed Markdown structure'
    )
  })

  it('splits long prose on source boundaries and preserves oversized unbroken tokens', () => {
    const text = 'translate '.repeat(799)
    const oversizedToken = 'A'.repeat(8_001)
    const long = `${text}more sentences ${oversizedToken} last part\n${'文'.repeat(8_001)}`
    const prepared = prepareReadingMarkdown(long)
    expect(prepared.segments.map((segment) => segment.length)).toEqual([7_994, 9, 9, 8_000, 1])
    expect(prepared.restore(['first', 'second', 'third', '甲', '乙'])).toBe(
      `first second ${oversizedToken} third\n甲乙`
    )
  })

  it('escapes syntax and rejects responses that would create autolinks or change structure', () => {
    const prepared = prepareReadingMarkdown('A sentence.')
    expect(prepared.restore(['![image](photo.png) **bold** <img src=photo.png>'])).toBe(
      '!&#91;image&#93;(photo.png) &#42;&#42;bold&#42;&#42; &#60;img src=photo.png&#62;'
    )
    expect(prepared.restore(['1. heading'])).toBe('1&#46; heading')
    expect(() => prepared.restore(['[click](https://example.com)'])).toThrow(
      'Reading translation changed Markdown structure'
    )
    expect(() => prepared.restore(['www.example.com'])).toThrow(
      'Reading translation changed Markdown structure'
    )
    expect(() => prepared.restore(['new issue #41'])).toThrow(
      'Reading translation changed Markdown structure'
    )
    expect(() => prepareReadingMarkdown('> A sentence.').restore(['[!WARNING]'])).toThrow(
      'Reading translation changed Markdown structure'
    )
  })

  it('rejects missing, blank, multiline, oversized, or non-string results atomically', () => {
    const { restore } = prepareReadingMarkdown('One sentence.\nAnother sentence.')
    expect(() => restore(['uno'])).toThrow('Incomplete reading translation')
    expect(() => restore(['uno', 'dos', 'tres'])).toThrow('Incomplete reading translation')
    expect(() => restore(['uno', ' '])).toThrow('Invalid reading translation')
    expect(() => restore(['uno', 'dos\n- tres'])).toThrow('Invalid reading translation')
    expect(() => restore(['uno', 'x'.repeat(24_001)])).toThrow('Invalid reading translation')
    expect(() => restore(['uno', undefined])).toThrow('Invalid reading translation')
  })
})
