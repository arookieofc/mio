#!/usr/bin/env node

import { pathToFileURL } from 'node:url'
import { fetchRepoReleasePage, githubReleaseJson as githubJson } from '../github-release-api.mjs'

export function matchingDesktopReleases(releases, tag) {
  const version = tag.startsWith('v') ? tag.slice(1) : tag
  return (releases ?? []).filter((release) => {
    const tagName = release?.tag_name
    const name = release?.name
    return tagName === tag || tagName === version || name === tag || name === version
  })
}

export async function restorePublishedDesktopReleasesToDraft({
  repo,
  tag,
  token,
  fetchImpl = fetch,
  log = console.log
}) {
  if (!repo) {
    throw new Error('repo is required')
  }
  if (!tag) {
    throw new Error('tag is required')
  }
  if (!token) {
    throw new Error('token is required')
  }

  const releases = await fetchRepoReleasePage(repo, token, fetchImpl)

  const matches = matchingDesktopReleases(releases, tag)
  if (matches.length === 0) {
    throw new Error(`No GitHub release named ${tag} was found after artifact upload`)
  }

  const restored = []
  for (const release of matches) {
    if (release?.draft === true) {
      continue
    }
    if (!Number.isInteger(release.id)) {
      throw new Error(`Release ${tag} is missing a GitHub release id`)
    }
    const patched = await githubJson(
      fetchImpl,
      `https://api.github.com/repos/${repo}/releases/${release.id}`,
      token,
      {
        method: 'PATCH',
        body: JSON.stringify({ draft: true, make_latest: 'false' })
      }
    )
    log(`Restored GitHub release ${release.id} (${release.tag_name}) to draft.`)
    restored.push(patched)
  }
  return restored
}

async function main() {
  // Windows pwsh does not expand bash-style $TAG argv; fall back to exported TAG.
  const tag = process.argv[2] || process.env.TAG
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN
  const repo = process.env.GITHUB_REPOSITORY || 'ely-xilian/mio'
  const restored = await restorePublishedDesktopReleasesToDraft({
    repo,
    tag,
    token,
    log: (message) => console.error(message)
  })
  if (restored.length > 0) {
    console.error(
      `::error::Release ${tag} was published during artifact upload. Restored ${restored.length} release(s) to draft so /releases/latest does not serve partial assets.`
    )
    process.exit(1)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
