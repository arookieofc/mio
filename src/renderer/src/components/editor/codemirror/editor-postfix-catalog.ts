import type { SourceSyntaxLanguage } from './source-syntax-inspection'

type Requirement = 'statement' | 'return' | 'async'
export type PostfixTemplate = {
  key: string
  example: string
  body: string
  requires?: Requirement
}

type Body = [key: string, example: string, body: string]

function statements(requirement: Requirement, bodies: Body[]): PostfixTemplate[] {
  return bodies.map(([key, example, body]) => ({ key, example, body, requires: requirement }))
}

const python = statements('statement', [
  ['if', 'if expression:', 'if $EXPR:\n\t${0:pass}'],
  ['while', 'while expression:', 'while $EXPR:\n\t${0:pass}'],
  ['for', 'for item in expression:', 'for ${1:item} in $EXPR:\n\t${0:pass}'],
  ['var', 'name = expression', '${1:value} = $EXPR$0'],
  ['print', 'print(expression)', 'print($EXPR)$0'],
  ['nn', 'if expression is not None:', 'if ($EXPR) is not None:\n\t${0:pass}'],
  ['null', 'if expression is None:', 'if ($EXPR) is None:\n\t${0:pass}']
])

const javascript = statements('statement', [
  ['const', 'const name = expression', 'const ${1:value} = $EXPR;$0'],
  ['var', 'const name = expression', 'const ${1:value} = $EXPR;$0'],
  ['let', 'let name = expression', 'let ${1:value} = $EXPR;$0'],
  ['for', 'for (const item of expression)', 'for (const ${1:item} of $EXPR) {\n\t$0\n}'],
  ['log', 'console.log(expression)', 'console.log($EXPR);$0'],
  ['nn', 'if (expression != null)', 'if (($EXPR) != null) {\n\t$0\n}'],
  ['null', 'if (expression == null)', 'if (($EXPR) == null) {\n\t$0\n}']
])

const java = statements('statement', [
  ['var', 'var name = expression', 'var ${1:value} = $EXPR;$0'],
  ['for', 'for (var item : expression)', 'for (var ${1:item} : $EXPR) {\n\t$0\n}'],
  ['sout', 'System.out.println(expression)', 'System.out.println($EXPR);$0'],
  ['nn', 'if (expression != null)', 'if (($EXPR) != null) {\n\t$0\n}'],
  ['null', 'if (expression == null)', 'if (($EXPR) == null) {\n\t$0\n}']
])

const rust = [
  { key: 'dbg', example: 'dbg!(expression)', body: 'dbg!($EXPR)$0' },
  { key: 'some', example: 'Some(expression)', body: 'Some($EXPR)$0' },
  ...statements('statement', [
    ['let', 'let name = expression', 'let ${1:value} = $EXPR;$0'],
    ['for', 'for item in expression', 'for ${1:item} in $EXPR {\n\t$0\n}']
  ])
]

const go = statements('statement', [
  ['var', 'name := expression', '${1:value} := $EXPR$0'],
  ['for', 'for _, item := range expression', 'for _, ${1:item} := range $EXPR {\n\t$0\n}'],
  ['nn', 'if expression != nil', 'if ($EXPR) != nil {\n\t$0\n}'],
  ['null', 'if expression == nil', 'if ($EXPR) == nil {\n\t$0\n}']
])

function catalog(language: SourceSyntaxLanguage, items: PostfixTemplate[]): PostfixTemplate[] {
  const py = language === 'python'
  const bare = language === 'go' || language === 'rust'
  const end = py || language === 'go' ? '' : ';'
  const condition = bare ? '$EXPR' : '($EXPR)'
  const loop = language === 'go' ? 'for' : 'while'
  return [
    { key: 'par', example: '(expression)', body: '($EXPR)$0' },
    {
      key: 'not',
      example: py ? 'not (expression)' : '!(expression)',
      body: py ? '(not ($EXPR))$0' : '(!($EXPR))$0'
    },
    {
      key: 'return',
      example: 'return expression',
      requires: 'return',
      body: `return $EXPR${end}$0`
    },
    ...(!py
      ? statements('statement', [
          ['if', `if ${bare ? 'expression' : '(expression)'}`, `if ${condition} {\n\t$0\n}`],
          [
            'while',
            `${loop} ${bare ? 'expression' : '(expression)'}`,
            `${loop} ${condition} {\n\t$0\n}`
          ]
        ])
      : []),
    ...(py || language === 'javascript'
      ? statements('async', [['await', 'await expression', '(await ($EXPR))$0']])
      : []),
    ...items
  ]
}

export const editorPostfixTemplates: Record<SourceSyntaxLanguage, PostfixTemplate[]> = {
  javascript: catalog('javascript', javascript),
  python: catalog('python', python),
  go: catalog('go', go),
  rust: catalog('rust', rust),
  java: catalog('java', java),
  cpp: catalog('cpp', [])
}
