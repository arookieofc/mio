import assert from 'node:assert/strict'
import { measureMarkdownCommentScan } from './markdown-comment-scan-measurement.mjs'
import { loadRichMarkdownBenchmarkArms } from './rich-markdown-benchmark-loader.mjs'

const baseline = process.argv[2] ?? '20ab9950654'
const arms = await loadRichMarkdownBenchmarkArms({ baseline, identityRoundTrip: true })
const results = []
for (const [name, content] of [
  ['plain', '# Heading\nOrdinary prose with <placeholder>.'],
  ['complete', '<!-- metadata --><span>text</span>'],
  ['unclosed-1000', '<!--x'.repeat(1000)],
  ['unclosed-8000', '<!--x'.repeat(8000)],
  ['preserved-html-and-unclosed-8000', `<span>text</span>${'<!--x'.repeat(8000)}<b>tail</b>`]
]) {
  assert.equal(
    arms.after.getMarkdownRichModeUnsupportedReason(content),
    arms.before.getMarkdownRichModeUnsupportedReason(content)
  )
  const iterations = name.includes('unclosed') ? 2 : 100
  const invoke = (arm) => arms[arm].getMarkdownRichModeUnsupportedReason(content)
  results.push({ name, ...measureMarkdownCommentScan(invoke, iterations) })
}
console.log(
  JSON.stringify(
    {
      baseline,
      node: process.version,
      platform: process.platform,
      roundTrip:
        'identity stub, modeling an already-cached lossless round trip; editor parsing excluded',
      results
    },
    null,
    2
  )
)
