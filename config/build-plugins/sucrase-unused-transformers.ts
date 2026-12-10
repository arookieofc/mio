/** Sucrase transformers plugin frames never enable; each embeds a bare `require('…')` as code text. */
const UNUSED_TRANSFORMERS = /^\.\/(?:FlowTransformer|ReactHotLoaderTransformer)(?:\.js)?$/
const SUCRASE_TRANSFORMERS_DIR =
  /[\\/]node_modules[\\/]sucrase[\\/]dist[\\/](?:esm[\\/])?transformers[\\/]/
const STUB_ID = '\0mio-sucrase-unused-transformer'

/** The stub's id when sucrase's transformer index imports an unused transformer; else null. */
export function resolveSucraseUnusedTransformer(
  source: string,
  importer: string | undefined
): string | null {
  return importer && SUCRASE_TRANSFORMERS_DIR.test(importer) && UNUSED_TRANSFORMERS.test(source)
    ? STUB_ID
    : null
}
