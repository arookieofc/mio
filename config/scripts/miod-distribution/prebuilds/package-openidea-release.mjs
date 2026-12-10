import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import * as tar from 'tar'
import floor from '../../native-build/linux/verify-linux-glibc-floor.cjs'
import { openIdeaPrebuildName } from '../../../../src/shared/editor/openidea-distribution.ts'
import { currentTarget } from './server-build-target.mjs'
import {
  openIdeaBuildInstall,
  openIdeaFileSha256,
  stageOpenIdeaServer
} from './stage-openidea-server.mjs'

const root = resolve(import.meta.dirname, '../../../..')
const target = currentTarget()
const directory = resolve(process.argv[3] ?? join(root, 'out/openidea-release'))
const filename = openIdeaPrebuildName(target)

async function pack() {
  await mkdir(directory, { recursive: true })
  const slot = await mkdtemp(join(directory, '.stage-'))
  try {
    const binary = await stageOpenIdeaServer(slot, target, {
      linuxRelease: process.argv.includes('--linux-release') && target.endsWith('-glibc')
    })
    const cwd = dirname(dirname(binary))
    if (target.endsWith('-glibc')) {
      floor.verifyLinuxGlibcFloor(cwd, { targetArch: process.arch })
    }
    const archive = join(directory, filename)
    tar.createSync({ cwd, file: archive, gzip: true, portable: true, noMtime: true }, [
      'bin',
      'licenses'
    ])
    if ((await stat(archive)).size === 0) {
      throw new Error(`Packing ${filename} produced an empty archive`)
    }
    await writeFile(`${archive}.sha256`, `${await openIdeaFileSha256(archive)}\n`)
    console.log(archive)
  } finally {
    await rm(slot, { recursive: true, force: true })
  }
}

async function prepareDesktopRelease() {
  const localOnly = process.argv.includes('--local-only')
  const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  const tag = process.argv[4] ?? `v${version}`
  const assets = {}
  for (const platform of localOnly ? [target] : ['win32-x64', 'darwin-arm64', 'linux-x64-glibc']) {
    const name = openIdeaPrebuildName(platform)
    const file = join(directory, name)
    const expected = (await readFile(`${file}.sha256`, 'utf8')).trim()
    const digest = await openIdeaFileSha256(file)
    if (digest !== expected) {
      throw new Error(`OpenIDEA release checksum mismatch for ${name}`)
    }
    assets[name] = digest
  }
  if (!assets[filename]) {
    throw new Error(`No desktop release package for ${target}`)
  }
  const cwd = openIdeaBuildInstall(target)
  await mkdir(cwd, { recursive: true })
  tar.extractSync({ cwd, file: join(directory, filename), strict: true }, ['bin'])
  if (!localOnly) {
    await writeFile(
      join(root, 'src/main/editor/openidea/openidea-release-assets.json'),
      `${JSON.stringify({ version, tag, assets }, null, 2)}\n`
    )
  }
}

if (process.argv[2] === 'prepare-desktop') {
  await prepareDesktopRelease()
} else if (process.argv[2] === 'pack') {
  await pack()
} else {
  throw new Error('Use pack or prepare-desktop followed by the package directory.')
}
