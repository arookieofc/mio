import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { DESKTOP_STABLE_TAG } from '../../config/scripts/release/versioning/release-tag-patterns.mjs'

const directory = process.argv[2]
const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url)))
const tag = process.argv[3] ?? `v${version}`
if (!DESKTOP_STABLE_TAG.test(tag) || tag.slice(1) !== version) {
  throw new Error(`Update tag ${tag} must match package.json version ${version}`)
}
const suffixes = {
  'windows-x86_64': '-setup.exe',
  'darwin-aarch64': '.app.tar.gz',
  'linux-x86_64': '.AppImage'
}
const platforms = {}
for (const target of readdirSync(directory, { withFileTypes: true })) {
  if (!target.isDirectory()) {
    continue
  }
  const suffix = suffixes[target.name]
  if (!suffix) {
    throw new Error(`Unsupported updater platform: ${target.name}`)
  }
  const root = join(directory, target.name)
  const files = readdirSync(root, { encoding: 'utf8', recursive: true }).filter((name) =>
    name.endsWith(suffix)
  )
  if (files.length !== 1) {
    throw new Error(`Expected one ${suffix} for ${target.name}`)
  }
  const artifact = files[0]
  const signature = readFileSync(join(root, `${artifact}.sig`), 'utf8').trim()
  if (!signature) {
    throw new Error(`Missing update signature for ${artifact}`)
  }
  platforms[target.name] = {
    signature,
    url: `https://github.com/${process.env.GITHUB_REPOSITORY || 'ely-xilian/mio'}/releases/download/${tag}/${encodeURIComponent(
      basename(artifact)
    )}`
  }
}
if (!Object.keys(platforms).length) {
  throw new Error('No signed update packages')
}
writeFileSync(
  join(directory, 'latest.json'),
  `${JSON.stringify({ version, pub_date: new Date().toISOString(), platforms }, null, 2)}\n`
)
