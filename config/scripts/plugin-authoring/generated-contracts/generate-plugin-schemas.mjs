// Generate published JSON Schemas and author references from the Zod schemas.
// Pass `--check` to fail when any generated file is missing or stale.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { loadPluginSchemaModule, REPO_ROOT } from './plugin-schema-module-loader.mjs'

const checkOnly = process.argv.includes('--check')
const files = loadPluginSchemaModule('manifest/plugin-json-schema.ts').pluginSchemaGeneratedFiles()
const stale = []

for (const [relative, content] of Object.entries(files)) {
  const target = path.join(REPO_ROOT, ...relative.split('/'))
  if (checkOnly) {
    const current = existsSync(target) ? readFileSync(target, 'utf8').replace(/\r\n/g, '\n') : null
    if (current !== content.replace(/\r\n/g, '\n')) {
      stale.push(relative)
    }
    continue
  }
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, content)
  console.log(`wrote ${relative}`)
}

if (checkOnly) {
  if (stale.length > 0) {
    console.error(
      `Generated plugin schemas/references are stale (${stale.join(', ')}). Run \`pnpm run generate:plugin-schemas\`.`
    )
    process.exit(1)
  }
  console.log(`Plugin schemas and references are up to date (${Object.keys(files).length} files).`)
}
