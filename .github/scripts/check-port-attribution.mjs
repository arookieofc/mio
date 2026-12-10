// Ported fixes credit their upstream author without pinging anyone. This checker reads the
// description outside code the way GitHub does: a bare `@login` notifies that account, and a bare
// `owner/repo#N` cross-references the other repository, which notifies everyone watching it.
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { visibleDescriptionLinePairs } from './markdown-visible-text.mjs'

const MAX_BODY_LENGTH = 65_536
const MENTION = /(^|[^\w`\\/.-])@([A-Za-z0-9][A-Za-z0-9_-]{0,38})/g
const CROSS_REFERENCE =
  /(^|[^\w`/.@-])([A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9][A-Za-z0-9_.-]*)#(\d+)/g

function scanLine(text) {
  const mentions = []
  const references = []
  for (const match of text.matchAll(MENTION)) {
    mentions.push(match[2])
  }
  for (const match of text.matchAll(CROSS_REFERENCE)) {
    references.push(`${match[2]}#${match[3]}`)
  }
  return { mentions, references }
}

/**
 * Flags attribution that would notify an upstream author. Inline code is a literal, exactly as
 * GitHub treats it: `owner/repo#12` in backticks links nothing.
 */
export function checkPortAttribution(body) {
  const text = body ?? ''
  if (text.length > MAX_BODY_LENGTH) {
    return { ok: false, reason: 'too-large', mentions: [], references: [] }
  }
  const mentions = []
  const references = []
  for (const line of visibleDescriptionLinePairs(text)) {
    const found = scanLine(line.withoutLiterals)
    mentions.push(...found.mentions)
    references.push(...found.references)
  }
  const uniqueMentions = [...new Set(mentions)]
  const uniqueReferences = [...new Set(references)]
  return {
    ok: uniqueMentions.length === 0 && uniqueReferences.length === 0,
    reason: 'ok',
    mentions: uniqueMentions,
    references: uniqueReferences
  }
}

function describe(result) {
  const parts = []
  if (result.mentions.length) {
    parts.push(`@${result.mentions.join(', @')}`)
  }
  if (result.references.length) {
    parts.push(result.references.join(', '))
  }
  return parts.join(' and ')
}

function main() {
  const result = checkPortAttribution(process.env.PR_BODY)
  const tooLarge = result.reason === 'too-large'
  const message = tooLarge
    ? 'The description exceeds this checker’s 65,536 UTF-16 code unit limit.'
    : result.ok
      ? 'The event snapshot pings no one outside inline code.'
      : `The description pings ${describe(result)}.`
  const fix =
    'Credit upstream authors as plain text (AmethystLiang, not @AmethystLiang) and wrap upstream links in backticks (`stablyai/orca#53426`): a bare @ mentions the account, and a bare owner/repo#N cross-references the other repository, which notifies its watchers. Move an intentional ping to a comment.'
  if (!result.ok) {
    console.log(`::error::${message} ${fix}`)
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## Port attribution\n\n${message}\n\n${result.ok ? '' : `${fix}\n\n`}Event: ${process.env.PR_EVENT_ACTION ?? 'pull request'}; head: ${/^[a-f\d]{40}$/i.test(process.env.PR_HEAD_SHA ?? '') ? process.env.PR_HEAD_SHA : 'unknown'}.\n`
    )
  }
  process.exitCode = result.ok ? 0 : 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
