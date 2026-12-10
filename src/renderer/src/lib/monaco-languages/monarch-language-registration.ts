import type * as Monaco from 'monaco-editor'

type MonarchMonaco = {
  languages: Pick<
    typeof Monaco.languages,
    'getLanguages' | 'register' | 'setLanguageConfiguration' | 'setMonarchTokensProvider'
  >
}

export function createMonarchLanguageRegistration(
  registration: Monaco.languages.ILanguageExtensionPoint,
  configuration: Monaco.languages.LanguageConfiguration,
  monarchLanguage: Monaco.languages.IMonarchLanguage
): (monaco: MonarchMonaco) => void {
  return (monaco) => {
    if (monaco.languages.getLanguages().some((language) => language.id === registration.id)) {
      return
    }
    monaco.languages.register(registration)
    monaco.languages.setLanguageConfiguration(registration.id, configuration)
    monaco.languages.setMonarchTokensProvider(registration.id, monarchLanguage)
  }
}
