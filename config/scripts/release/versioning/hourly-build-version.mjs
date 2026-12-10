import {
  createTimestampedBuildVersion,
  formatNumberedReleaseName,
  getNumberedBuildIdentity,
  nextBuildNumber,
  runNumberedBuildVersionCli
} from './build-version.mjs'

export const createHourlyBuildVersion = (baseVersion, date) =>
  createTimestampedBuildVersion('hourly', baseVersion, date)
export const nextHourlyBuildNumber = (baseVersion, releaseNames = []) =>
  nextBuildNumber(baseVersion, releaseNames)
export const formatHourlyReleaseName = (version, buildNumber, commit, date) =>
  formatNumberedReleaseName('hourly', version, buildNumber, commit, date)
export const getHourlyBuildIdentity = (now = new Date(), options = {}) =>
  getNumberedBuildIdentity('hourly', now, options)

runNumberedBuildVersionCli(import.meta.filename, getHourlyBuildIdentity, 'MIO_HOURLY_RELEASE_NAMES')
