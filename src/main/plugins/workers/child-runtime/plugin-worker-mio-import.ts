// No `node:module` import here: `mio plugin test` loads this on Node 20.6, which has no registerHooks.

export const isMioSpecifier = (specifier: string): boolean =>
  specifier === 'mio' || specifier.startsWith('mio/')

/** Why a worker cannot import `mio` at run time; `mio plugin test` says the same. */
export function pluginWorkerMioImportMessage(specifier: string): string {
  return `cannot import "${specifier}" at run time: it only provides types. Write \`import type { MioWorkerApi } from 'mio/worker'\` and use the \`mio\` object passed to activate(mio).`
}
