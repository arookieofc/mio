const API_VERSION = '2022-11-28'

export async function githubReleaseFetch(fetchImpl, url, token, options = {}) {
  const res = await fetchImpl(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': API_VERSION,
      ...options.headers
    }
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`GitHub request failed ${res.status} ${res.statusText}: ${body.slice(0, 300)}`)
  }
  return res
}

export async function githubReleaseJson(fetchImpl, url, token, options) {
  const res = await githubReleaseFetch(fetchImpl, url, token, options)
  return res.json()
}

export async function fetchRepoReleasePage(repo, token, fetchImpl, page) {
  const pageQuery = page === undefined ? '' : `&page=${page}`
  const releases = await githubReleaseJson(
    fetchImpl,
    `https://api.github.com/repos/${repo}/releases?per_page=100${pageQuery}`,
    token
  )
  if (!Array.isArray(releases)) {
    const pageLabel = page === undefined ? '' : ` page ${page}`
    throw new Error(`GitHub releases response${pageLabel} for ${repo} was not an array`)
  }
  return releases
}

export async function fetchRepoReleases(repo, token, fetchImpl) {
  const releases = []
  for (let page = 1; ; page += 1) {
    const pageReleases = await fetchRepoReleasePage(repo, token, fetchImpl, page)
    releases.push(...pageReleases)
    if (pageReleases.length < 100) {
      return releases
    }
  }
}
