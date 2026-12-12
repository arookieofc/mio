#!/usr/bin/env node

import { pathToFileURL } from 'node:url'

import { DESKTOP_STABLE_TAG } from './release-tag-patterns.mjs'
import { fetchRepoReleases } from '../github-release-api.mjs'

export function parseDesktopStableTag(tag) {
  const match = DESKTOP_STABLE_TAG.exec(tag)
  if (!match) {
    return null
  }

  return {
    tag,
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3])
  }
}

export function latestStableDesktopReleaseTag(releases) {
  const stableTags = releases
    .filter((release) => release?.draft !== true)
    .map((release) => parseDesktopStableTag(release?.tag_name ?? release?.tagName ?? ''))
    .filter(Boolean)
    .sort((a, b) => a.major - b.major || a.minor - b.minor || a.patch - b.patch)

  return stableTags.at(-1)?.tag ?? ''
}

export async function fetchReleases(repo, token, fetchImpl = fetch) {
  if (!repo) {
    throw new Error('repo is required')
  }
  if (!token) {
    throw new Error('token is required')
  }

  return fetchRepoReleases(repo, token, fetchImpl)
}

async function main() {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN
  const repo = process.env.GITHUB_REPOSITORY || 'ely-xilian/mio'
  const releases = await fetchReleases(repo, token)
  process.stdout.write(latestStableDesktopReleaseTag(releases))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
}
