import {
  createTimestampedBuildVersion,
  formatNumberedReleaseName,
  getNumberedBuildIdentity,
  nextBuildNumber,
  runNumberedBuildVersionCli
} from './build-version.mjs'

export const createDailyBuildVersion = (baseVersion, date) =>
  createTimestampedBuildVersion('daily', baseVersion, date)
export const nextDailyBuildNumber = (baseVersion, releaseNames = []) =>
  nextBuildNumber(baseVersion, releaseNames)
export const formatDailyReleaseName = (version, buildNumber, commit, date) =>
  formatNumberedReleaseName('daily', version, buildNumber, commit, date)
export const getDailyBuildIdentity = (now = new Date(), options = {}) =>
  getNumberedBuildIdentity('daily', now, options)

runNumberedBuildVersionCli(import.meta.filename, getDailyBuildIdentity, 'MIO_DAILY_RELEASE_NAMES')
