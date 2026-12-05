import { readFileSync } from 'node:fs'
import process from 'node:process'

const messageFile = process.argv[2]
if (!messageFile) {
  console.error('Usage: check-conventional-commit-message.mjs <message-file>')
  process.exit(2)
}

const subject = readFileSync(messageFile, 'utf8').split(/\r?\n/, 1)[0].trim()
const conventional = /^[a-z][a-z0-9-]*(?:\([^()\r\n]+\))?!?:\s+\S/.test(subject)
const generated = /^(?:Merge|Revert)\s/.test(subject)
if (!conventional && !generated) {
  console.error(
    `Commit subject must use Conventional Commits, for example "feat: replace native tooltips". Received: ${subject}`
  )
  process.exitCode = 1
}
