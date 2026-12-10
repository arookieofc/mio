import type {
  EditorLiveTemplate,
  EditorTemplateLanguage
} from '../../../../../shared/editor/editor-live-templates'

type LanguageTemplates = Readonly<Record<string, string>>

const javaScript: LanguageTemplates = {
  clog: 'console.log(${1:value})$0',
  afn: 'async function ${1:name}(${2:args}) {\n\t$0\n}'
}

export const builtInLiveTemplates: Record<EditorTemplateLanguage, LanguageTemplates> = {
  javascript: javaScript,
  typescript: javaScript,
  python: {
    pdef: 'def ${1:name}(${2:args}):\n\t$0',
    pmain: 'if __name__ == "__main__":\n\t$0'
  },
  go: {
    gerr: 'if err != nil {\n\treturn ${1:err}\n}$0',
    gfn: 'func ${1:name}(${2:args}) {\n\t$0\n}'
  },
  rust: {
    rfn: 'fn ${1:name}(${2:args}) {\n\t$0\n}',
    rtest: '#[test]\nfn ${1:test_name}() {\n\t$0\n}'
  },
  java: {
    psvm: 'public static void main(String[] args) {\n\t$0\n}',
    sout: 'System.out.println(${1:value});$0'
  }
}

const languageAliases = new Map<string, EditorTemplateLanguage>([
  ['javascript', 'javascript'],
  ['javascriptreact', 'javascript'],
  ['js', 'javascript'],
  ['jsx', 'javascript'],
  ['mjs', 'javascript'],
  ['cjs', 'javascript'],
  ['typescript', 'typescript'],
  ['typescriptreact', 'typescript'],
  ['ts', 'typescript'],
  ['tsx', 'typescript'],
  ['mts', 'typescript'],
  ['cts', 'typescript'],
  ['python', 'python'],
  ['py', 'python'],
  ['pyi', 'python'],
  ['pyw', 'python'],
  ['go', 'go'],
  ['rust', 'rust'],
  ['rs', 'rust'],
  ['java', 'java']
])

export function editorTemplatesForFile(
  custom: EditorLiveTemplate[],
  language: string,
  filePath: string
): LanguageTemplates | undefined {
  const knownLanguage =
    languageAliases.get(language.toLowerCase()) ??
    languageAliases.get(filePath.split(/[\\/]/).at(-1)?.split('.').at(-1)?.toLowerCase() ?? '')
  if (!knownLanguage) {
    return undefined
  }
  return {
    ...builtInLiveTemplates[knownLanguage],
    ...Object.fromEntries(
      custom
        .filter((template) => template.language === knownLanguage)
        .map((template) => [template.abbreviation, template.body])
    )
  }
}
