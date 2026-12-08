import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  readPublishedVersionsFromEnv,
  resolveDevChannelBaseVersion
} from './dev-channel-base-version.mjs'
import { formatReleaseTitleTimestamp } from './release-title-timestamp.mjs'

function channelLabel(channel) {
  return `${channel[0].toUpperCase()}${channel.slice(1)}`
}

// UTC tags sort chronologically by semver; adhoc includes seconds to distinguish concurrent branches.
export function createTimestampedBuildVersion(channel, baseVersion, date, includeSeconds = false) {
  const match = /^(\d+\.\d+\.\d+)(?:-[0-9A-Za-z.-]+)?$/.exec(baseVersion)
  if (!match) {
    throw new Error(`Package version is not valid semver: ${baseVersion}`)
  }
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error(`${channelLabel(channel)} build timestamp is invalid.`)
  }
  const values = [
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes()
  ]
  if (includeSeconds) {
    values.push(date.getUTCSeconds())
  }
  const stamp = values
    .map((value, index) => String(value).padStart(index === 0 ? 4 : 2, '0'))
    .join('')
  // Strip the RC tail so unreviewed builds sort below RC/stable for explicit selection only.
  return `${match[1]}-${channel}.${stamp}`
}

// Restart numbering per base version; use max title number, not count, so pruning cannot reissue numbers.
export function nextBuildNumber(baseVersion, releaseNames = []) {
  const prefix = `${baseVersion} • `
  const highest = releaseNames.reduce((max, entry) => {
    const name = String(entry ?? '')
    if (!name.startsWith(prefix)) {
      return max
    }
    const match = /^(\d+) • /.exec(name.slice(prefix.length))
    return match ? Math.max(max, Number(match[1])) : max
  }, 0)
  return highest + 1
}

export function formatBuildReleaseName(version, qualifier, commit, date) {
  return [
    version.split('-')[0],
    qualifier,
    formatReleaseTitleTimestamp(date),
    commit.slice(0, 7)
  ].join(' • ')
}

export function formatNumberedReleaseName(channel, version, buildNumber, commit, date) {
  if (!Number.isInteger(buildNumber) || buildNumber < 1) {
    throw new Error(
      `${channelLabel(channel)} build number must be a positive integer: ${buildNumber}`
    )
  }
  return formatBuildReleaseName(version, String(buildNumber).padStart(2, '0'), commit, date)
}

export function resolveBuildContext(packageVersion, publishedVersions) {
  const versionFromPackage =
    packageVersion ?? JSON.parse(readFileSync(resolve('package.json'), 'utf8')).version
  const commit = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], {
    encoding: 'utf8'
  }).trim()
  return {
    commit,
    base: resolveDevChannelBaseVersion(versionFromPackage, publishedVersions)
  }
}

// Resolve published tags before counting so numbering uses the actual base version.
export function getNumberedBuildIdentity(
  channel,
  now,
  { packageVersion, publishedVersions, releaseNames } = {}
) {
  const { commit, base } = resolveBuildContext(packageVersion, publishedVersions ?? [])
  const version = createTimestampedBuildVersion(channel, base, now)
  const buildNumber = nextBuildNumber(base, releaseNames ?? [])
  return {
    commit,
    version,
    buildNumber,
    name: formatNumberedReleaseName(channel, version, buildNumber, commit, now)
  }
}

export function runNumberedBuildVersionCli(entryFilename, getIdentity, releaseNamesEnv) {
  if (!process.argv[1] || resolve(process.argv[1]) !== resolve(entryFilename)) {
    return
  }
  const identity = getIdentity(new Date(), {
    publishedVersions: readPublishedVersionsFromEnv(),
    // Titles are newline separated and contain spaces, unlike the version list.
    releaseNames: (process.env[releaseNamesEnv] ?? '').split('\n').filter(Boolean)
  })
  process.stdout.write(
    `version=${identity.version}\ncommit=${identity.commit}\nbuild_number=${identity.buildNumber}\nname=${identity.name}\n`
  )
}
