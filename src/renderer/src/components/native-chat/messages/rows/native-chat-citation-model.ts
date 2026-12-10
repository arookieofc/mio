import {
  isToolCallBlock,
  type NativeChatBlock
} from '../../../../../../shared/native-chat/native-chat-types'
import { toolWebSearchResults } from '../../../../../../shared/native-chat/tools/native-chat-tool-identity'

/** A source a provider actually reported, never a synthesised match score. */
export type NativeChatCitationReference = {
  url?: string
  /** Path as the provider wrote it; display and open it unchanged. */
  path?: string
  title?: string
  quote?: string
}

export type NativeChatCitationSource = {
  /** Stable across renders and dedup passes. */
  id: string
  kind: 'web' | 'file'
  title: string
  /** Domain for a URL, normalized path for a file. */
  location: string
  url: string | null
  path: string | null
  quote: string | null
}

const MAX_CITATIONS = 20
const MAX_TITLE_LENGTH = 200
const MAX_QUOTE_LENGTH = 1200

function truncate(value: string, limit: number): string {
  return value.length <= limit ? value : `${value.slice(0, limit - 1)}…`
}

/** Lowercase scheme and host, drop a default port and the fragment, keep the query. */
export function normalizeNativeChatCitationUrl(raw: string): {
  canonicalUrl: string
  domain: string
} | null {
  const trimmed = raw.trim()
  if (!/^https?:\/\//i.test(trimmed)) {
    return null
  }
  try {
    const url = new URL(trimmed)
    if (!url.hostname || url.username || url.password) {
      return null
    }
    const protocol = url.protocol.toLowerCase()
    const defaultPort =
      (protocol === 'http:' && url.port === '80') || (protocol === 'https:' && url.port === '443')
    if (defaultPort) {
      url.port = ''
    }
    url.hash = ''
    if (url.pathname === '/' && url.search === '') {
      return { canonicalUrl: `${url.protocol}//${url.host}`, domain: url.hostname }
    }
    return { canonicalUrl: url.href, domain: url.hostname }
  } catch {
    return null
  }
}

/** Windows and POSIX separators collapse to one slash so one file is one citation. */
export function normalizeNativeChatCitationPath(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed || /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)) {
    return null
  }
  const normalized = trimmed.replace(/\\/g, '/').replace(/\/{2,}/g, '/')
  if (normalized === '/') {
    return normalized
  }
  return normalized.endsWith('/') ? normalized.slice(0, -1) : normalized
}

export function nativeChatCitationDomain(domain: string): string {
  return domain.replace(/^www\./i, '')
}

/** The final segment, whichever separator the host reported. */
export function nativeChatCitationPathLabel(path: string): string {
  return path.split('/').findLast((part) => part.length > 0) ?? path
}

function normalizeTitle(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim()
  return truncate(trimmed && trimmed.length > 0 ? trimmed : fallback, MAX_TITLE_LENGTH)
}

function normalizeQuote(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? truncate(trimmed, MAX_QUOTE_LENGTH) : null
}

/** Normalize once, dedupe by canonical URL or path, and keep the first title while filling a quote. */
export function normalizeNativeChatCitationSources(
  references: readonly NativeChatCitationReference[]
): NativeChatCitationSource[] {
  const sources: NativeChatCitationSource[] = []
  const byId = new Map<string, NativeChatCitationSource>()
  for (const reference of references) {
    if (sources.length >= MAX_CITATIONS) {
      break
    }
    const web = reference.url === undefined ? null : normalizeNativeChatCitationUrl(reference.url)
    const path =
      web === null && reference.path !== undefined
        ? normalizeNativeChatCitationPath(reference.path)
        : null
    if (web === null && path === null) {
      continue
    }
    const id = web !== null ? `web:${web.canonicalUrl}` : `file:${path}`
    const existing = byId.get(id)
    const quote = normalizeQuote(reference.quote)
    if (existing) {
      if (existing.quote === null && quote !== null) {
        existing.quote = quote
      }
      continue
    }
    const source: NativeChatCitationSource =
      web !== null
        ? {
            id,
            kind: 'web',
            title: normalizeTitle(reference.title, nativeChatCitationDomain(web.domain)),
            location: nativeChatCitationDomain(web.domain),
            url: web.canonicalUrl,
            path: null,
            quote
          }
        : {
            id,
            kind: 'file',
            title: normalizeTitle(reference.title, nativeChatCitationPathLabel(path!)),
            location: path!,
            url: null,
            path,
            quote
          }
    byId.set(id, source)
    sources.push(source)
  }
  return sources
}

/** Search annotations the run already recorded, one citation per result. */
export function nativeChatCitationSourcesFromBlocks(
  blocks: readonly NativeChatBlock[]
): NativeChatCitationSource[] {
  const references: NativeChatCitationReference[] = []
  for (const block of blocks) {
    if (!isToolCallBlock(block)) {
      continue
    }
    for (const hit of toolWebSearchResults(block.webSearchResults)) {
      references.push({ title: hit.title, url: hit.url })
    }
  }
  return normalizeNativeChatCitationSources(references)
}
