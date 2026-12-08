const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./fixtures/typescript.cjs')

const { articleHref, getContentBadge, isArticlePath, isContentType } = load('lib/contentTaxonomy.ts')
const { validateEditorialProtocol, presentBrief, stripTakeaways, sourceKey, tidyBriefSources } = load('lib/editorialProtocol.ts')
const { feedPageNumber, feedPagePath, validFeedCursor } = load('lib/feedPagination.ts')
const { serializeJsonLd } = load('lib/seo.ts')

test('post paths and badges use the persisted editorial type', () => {
  for (const [type, path, label, color] of [
    ['brief', '/briefs/story/', 'INDUSTRY BRIEF', 'blue'],
    ['analysis', '/analysis/story/', 'LOC ANALYSIS', 'purple'],
    ['report', '/reports/story/', 'MONTHLY REPORT', 'emerald'],
  ]) {
    assert.equal(articleHref({ slug: '2026/11/15/Story', content_type: type }), path)
    assert.equal(isArticlePath(path), true)
    assert.deepEqual(getContentBadge(type), { label, className: `bg-${color}-100 text-${color}-800` })
  }
  assert.equal(articleHref({ slug: 'monthly-report-february-2026', article_type: 'monthly-summary' }), '/reports/february-2026-localization-industry-report/')
  assert.equal(isArticlePath('/analysis/'), false)
  assert.equal(isContentType('articles'), false)
})

test('only positive whole-number feed paths and valid cursors are accepted', () => {
  for (const input of ['0', '-1', '01', '1.5', '1x', '1e2', '2147483647']) assert.equal(feedPageNumber(input), null)
  assert.equal(feedPageNumber('2'), 2)
  assert.equal(feedPagePath(1), '/')
  assert.equal(feedPagePath(2), '/page/2/')
  assert.equal(validFeedCursor({ publishedAt: '2026-11-15T10:00:00+00:00', id: '000-111' }), true)
  assert.equal(validFeedCursor({ publishedAt: '2026-11-15T10:00:00Z,invalid', id: '000-111' }), false)
})

const original = 'https://example.test/news?edition=1'
const lead = `[The original publisher](${original}) announced a new localization service on Monday.`
const paragraph = 'Buyers already evaluating new localization services can use the announcement to identify which workflows the new provider intends to support.'
const takeaways = '## Why this matters\n\n- Buyers can plan a pilot against real project requirements.\n- Procurement teams can verify which languages are covered.'
const footnote = `*Sources: [The original publisher](${original})*`
const brief = [lead, paragraph.repeat(10).replaceAll('.Buyers', '. Buyers'), footnote].join('\n\n')

test('brief approval needs a source URL and the word range, not a footnote, opening link or takeaways', () => {
  assert.doesNotThrow(() => validateEditorialProtocol('brief', brief, original))
  assert.throws(() => validateEditorialProtocol('brief', brief, null), /valid original source/)
  // The opening paragraph no longer has to link the source (owner's call, 2026-11-26).
  assert.doesNotThrow(() => validateEditorialProtocol('brief', brief.replace(lead, 'The publisher made an announcement on Monday about a new localization service.'), original))
  // Nor does it need a closing Sources line citing that source (owner's call, 2026-12-08).
  assert.doesNotThrow(() => validateEditorialProtocol('brief', brief.replace(footnote, footnote.slice(1)), original))
  assert.doesNotThrow(() => validateEditorialProtocol('brief', brief.replace(footnote, footnote.replace('edition=1', 'edition=2')), original))
  assert.throws(() => validateEditorialProtocol('brief', [lead, footnote].join('\n\n'), original), /200 and 450 words/)
  assert.equal(presentBrief(brief), brief)
})

test('brief credits accept the same source written differently', () => {
  const episode = 'https://www.youtube.com/watch?v=abc123XYZ'
  assert.equal(sourceKey('https://youtu.be/abc123XYZ?si=share'), sourceKey(episode))
  assert.equal(sourceKey('https://m.youtube.com/watch?v=abc123XYZ&t=42'), sourceKey(episode))
  assert.equal(sourceKey('https://example.test/news/?utm_source=x&edition=1'), sourceKey('https://www.example.test/news?edition=1'))
  assert.notEqual(sourceKey('https://example.test/news?edition=2'), sourceKey(original))
  const shortForm = brief.replaceAll(original, 'https://www.example.test/news/?edition=1&utm_medium=feed')
  assert.doesNotThrow(() => validateEditorialProtocol('brief', shortForm, original))
})

test('a brief publishes without a closing Sources line, or with one citing another source', () => {
  assert.doesNotThrow(() => validateEditorialProtocol('brief', brief.replace(footnote, '*Sources: [Elsewhere](https://other.test/x)*'), original))
  assert.doesNotThrow(() => validateEditorialProtocol('brief', brief.replace(footnote, ''), original))
})

test('briefs render as written: no Sources line is added', () => {
  const episode = 'https://www.youtube.com/watch?v=abc123XYZ'
  const body = paragraph.repeat(10).replaceAll('.Buyers', '. Buyers')
  const credited = `${body}\n\nSource: Nimdzi Live – Interview with a guest.`
  assert.equal(presentBrief(credited), credited)
  assert.doesNotThrow(() => validateEditorialProtocol('brief', credited, episode))
  // An existing multi-source line is left untouched.
  const multi = brief.replace(footnote, `*Sources: [A](${original}), [B](https://other.test/x)*`)
  assert.equal(presentBrief(multi), multi)
})

test('a Sources line run on from the last paragraph, after <br /> lines or split across lines, still counts', () => {
  const episode = 'https://www.youtube.com/watch?v=l9xunThSR4Q'
  const body = paragraph.repeat(10).replaceAll('.Buyers', '. Buyers')
  // As the Signal Room re-run came out: no blank line, a <br /> line, and the link split.
  const written = `${body}\nFor a deeper dive, check out the full episode.\n<br /><br />\n*Sources: [The Buyer of the Future -The Signal Room Podcast]\n(${episode})*`
  assert.doesNotThrow(() => validateEditorialProtocol('brief', written, episode))
  const tidy = tidyBriefSources(written)
  assert.ok(tidy.endsWith(`check out the full episode.\n\n*Sources: [The Buyer of the Future -The Signal Room Podcast](${episode})*`))
  assert.doesNotMatch(tidy, /<br/)
  // Rendering tidies it too and does not add a second Sources line.
  assert.equal((presentBrief(written).match(/\*Sources:/g) || []).length, 1)
  // Run on without any break at all.
  assert.doesNotThrow(() => validateEditorialProtocol('brief', `${body}\n*Sources: [Signal Room](${episode})*`, episode))
  // Text after a Sources line is fine too: the line is no longer required.
  assert.doesNotThrow(() => validateEditorialProtocol('brief', `${body}\n\n*Sources: [Signal Room](${episode})*\n\nMore text after.`, episode))
  assert.equal(tidyBriefSources(brief), brief)
})

test('stored "Why this matters" bullet lists are removed when a brief renders', () => {
  const stored = [lead, paragraph, takeaways, footnote].join('\n\n')
  assert.equal(presentBrief(stored), [lead, paragraph, footnote].join('\n\n'))
  assert.equal(stripTakeaways(`${paragraph}\n\n${takeaways}`), paragraph)
  const prose = `${paragraph}\n\n## Why this matters\n\nA written section that argues a point.`
  assert.equal(stripTakeaways(prose), prose)
})

test('historical briefs render without takeaways or an added Sources line', () => {
  const legacy = 'A historical brief about the release.\n\nAdditional detail.'
  assert.equal(presentBrief(legacy), legacy)
})

test('analysis citations stay inline, with an exception for official document lists', () => {
  assert.doesNotThrow(() => validateEditorialProtocol('analysis', `The [publisher's market report](${original}) describes the change.`))
  assert.doesNotThrow(() => validateEditorialProtocol('analysis', `- [The publisher](${original}) describes the price impact.`))
  assert.throws(() => validateEditorialProtocol('analysis', `The market changed.\n\n## Sources\n\n- [Publisher](${original})`), /body paragraphs/)
  assert.throws(() => validateEditorialProtocol('analysis', `The market changed.\n\n- [Publisher](${original})`), /body paragraphs/)
  assert.doesNotThrow(() => validateEditorialProtocol('analysis', '## References\n\n- [Official benchmark](https://example.test/research.pdf?edition=1)'))
})

test('structured data remains valid JSON even when post titles contain HTML', () => {
  const object = { headline: '</script><b>Title</b>' }
  const serialized = serializeJsonLd(object)
  assert.doesNotMatch(serialized, /</)
  assert.deepEqual(JSON.parse(serialized), object)
})
