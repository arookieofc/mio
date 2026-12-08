import { resolve } from 'node:path'
import { readPublishedVersionsFromEnv } from './dev-channel-base-version.mjs'
import {
  createTimestampedBuildVersion,
  formatBuildReleaseName,
  resolveBuildContext
} from './build-version.mjs'

/** Long enough to name a feature, short enough that a picker row stays readable. */
export const ADHOC_LABEL_MAX_LENGTH = 32

// UTC seconds avoid tag collisions between concurrent branch builds; hourly runs serialize and can use minutes.
export function createAdhocBuildVersion(baseVersion, date) {
  return createTimestampedBuildVersion('adhoc', baseVersion, date, true)
}

// Replace title separators/newlines from dispatch labels to prevent forged fields and broken GITHUB_OUTPUT lines.
export function normalizeAdhocLabel(label) {
  const cleaned = String(label ?? '')
    // `refs/heads/x` and `origin/x` are what a ref input tends to arrive as; the
    // prefix is noise in a title where every row is already a branch build.
    .replace(/^(?:refs\/heads\/|origin\/)/, '')
    .replace(/[^\p{L}\p{N}._/-]+/gu, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, ADHOC_LABEL_MAX_LENGTH)
    // Truncation can land mid-separator, leaving a title ending in `-` or `/`.
    .replace(/[-._/]+$/, '')
  if (!cleaned) {
    throw new Error(`Adhoc label has no usable characters: ${JSON.stringify(label)}`)
  }
  return cleaned
}

// Release title names the branch where hourly uses a counter, distinguishing simultaneous adhoc builds in the picker.
export function formatAdhocReleaseName(version, label, commit, date) {
  return formatBuildReleaseName(version, normalizeAdhocLabel(label), commit, date)
}

export function getAdhocBuildIdentity(now = new Date(), label = '', publishedVersions = []) {
  const { commit, base } = resolveBuildContext(undefined, publishedVersions)
  const version = createAdhocBuildVersion(base, now)
  return {
    commit,
    version,
    label: normalizeAdhocLabel(label),
    name: formatAdhocReleaseName(version, label, commit, now)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const identity = getAdhocBuildIdentity(
    new Date(),
    process.env.MIO_ADHOC_LABEL ?? '',
    readPublishedVersionsFromEnv()
  )
  // Consumed by the workflow via $GITHUB_OUTPUT.
  process.stdout.write(
    `version=${identity.version}\ncommit=${identity.commit}\nlabel=${identity.label}\nname=${identity.name}\n`
  )
}
