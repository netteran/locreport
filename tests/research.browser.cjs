// Run against the isolated app/fixture described in docs/research-workflow.md.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000'
const ids = ['30000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002']
const compId = '40000000-0000-4000-8000-000000000001',
  draftId = '50000000-0000-4000-8000-000000000001'
const candidates = ids.map((id, i) => ({
  id,
  title: `Evidence source ${i + 1}`,
  source_url: `https://source${i + 1}.example.test/news`,
  source_name: `Publisher ${i + 1}`,
  source_feed_id: null,
  source_published_at: '2026-11-13T09:00:00Z',
  extracted_facts: `Specific sourced evidence ${i + 1}`,
  quality: 'full',
  topics: ['Enterprise interpreting'],
  entities: ['provider'],
  status: 'available',
  processing_status: 'ready',
  review_reason: null,
  event_id: null,
  suggested_event_id: null,
  reserved_by: null,
  created_at: '2026-11-13T09:05:00Z'
}))
;(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  })
  try {
    const context = await browser.newContext()
    await context.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort())
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    // A cron bearer alone must never authorize generation/publication.
    for (const path of [`/api/compositions/${compId}/generate`, `/api/drafts/${draftId}`]) {
      const r = await context.request.fetch(base + path, {
        method: path.endsWith('generate') ? 'POST' : 'PATCH',
        headers: { Authorization: 'Bearer fixture-cron' },
        data: { status: 'approved' }
      })
      assert.equal(r.status(), 401)
    }
    const now = Math.floor(Date.now() / 1000)
    const user = {
      id: '90000000-0000-4000-8000-000000000001',
      email: 'editor@example.test',
      aud: 'authenticated',
      role: 'authenticated'
    }
    const token = [
      Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
      Buffer.from(
        JSON.stringify({
          sub: user.id,
          email: user.email,
          aud: 'authenticated',
          role: 'authenticated',
          iat: now,
          exp: now + 3600
        })
      ).toString('base64url'),
      'fixture'
    ].join('.')
    const session = {
      access_token: token,
      refresh_token: 'fixture-refresh',
      expires_at: now + 3600,
      expires_in: 3600,
      token_type: 'bearer',
      user
    }
    await context.addCookies([
      {
        name: 'sb-127-auth-token',
        value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'),
        url: base
      }
    ])
    if (process.env.TEST_SCHEMA === 'legacy') {
      for (const [path, method] of [
        ['/api/candidates', 'GET'],
        [`/api/compositions/${compId}/generate`, 'POST'],
        [`/api/drafts/${draftId}`, 'PATCH']
      ]) {
        const response = await context.request.fetch(base + path, {
          method,
          data: method === 'GET' ? undefined : { status: 'approved' }
        })
        assert.equal(response.status(), 503)
        assert.match((await response.json()).error, /20261113_research_publications.sql/)
      }
      const processing = await context.request.post(base + '/api/research/process', {
        headers: { Authorization: 'Bearer fixture-cron' },
        data: {}
      })
      assert.equal(processing.status(), 503)
      await page.goto(base + '/fact-flow')
      await page
        .getByRole('link', { name: 'A sourced industry announcement.', exact: true })
        .waitFor()
      assert.equal(await page.getByText('Private pending fact', { exact: true }).count(), 0)
      await page
        .getByRole('link', { name: 'LocReport coverage: Combined analysis →', exact: true })
        .waitFor()
      const rss = await context.request.get(base + '/fact-flow/feed.xml')
      assert.equal(rss.status(), 200)
      const xml = await rss.text()
      assert.match(xml, /A sourced industry announcement/)
      assert.doesNotMatch(xml, /Private pending fact/)
      await page.goto(base + '/')
      await page
        .getByRole('link', { name: 'A sourced industry announcement.', exact: true })
        .waitFor()
      assert.equal(errors.length, 0, errors.join('\n'))
      console.log(
        'Legacy schema browser checks passed: public news/homepage/RSS remain readable; research and publishing return migration-required 503.'
      )
      return
    }
    let generationCalls = 0,
      savedBrief = null
    const composition = {
      id: compId,
      title: 'Working analysis',
      angle: '',
      personal_experience: '',
      target_words: 1400,
      status: 'editing',
      draft_id: null,
      last_error: null,
      composition_sources: candidates.map((snapshot, i) => ({
        candidate_id: snapshot.id,
        snapshot,
        covered: false,
        position: i
      }))
    }
    // Searching asks the server, which reaches sources older than the loaded page.
    await page.route('**/api/candidates?q=*', (route) => {
      const q = new URL(route.request().url()).searchParams.get('q').toLowerCase()
      return route.fulfill({ json: { candidates: candidates.filter(c => c.title.toLowerCase().includes(q)) } })
    })
    let checkCalls = 0, verdict = 'arguable'
    await page.route(`**/api/compositions/${compId}/check`, (route) => {
      checkCalls++
      return route.fulfill({ json: { verdict, reason: 'A buyer could disagree.', objection: 'Large buyers already have connectors.', question: 'Which buyers?', unread_links: [] } })
    })
    await page.route('**/api/candidates', (route) =>
      route.fulfill({
        json: {
          candidates,
          events: []
        }
      })
    )
    await page.route('**/api/compositions', (route) => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { compositions: [
        { id: compId, title: 'Unfinished argument', status: 'editing', draft_id: null, last_error: null },
        { id: compId, title: 'Live argument', status: 'published', draft_id: draftId, last_error: null }
      ] } })
      const body = route.request().postDataJSON(), selected = body.candidate_ids
      Object.assign(composition, { title: body.title || '', angle: body.angle || '', personal_experience: '', claim: '', counterargument: '', own_evidence: '', draft_id: null, status: 'editing' })
      composition.composition_sources = candidates.filter(c => selected.includes(c.id)).map((snapshot, i) => ({
        candidate_id: snapshot.id, snapshot, covered: false, position: i
      }))
      return route.fulfill({ status: 201, json: { id: compId } })
    })
    await page.route(`**/api/compositions/${compId}`, async (route) => {
      if (route.request().method() === 'PATCH') {
        savedBrief = route.request().postDataJSON()
        Object.assign(composition, savedBrief)
        composition.composition_sources = savedBrief.candidate_ids.map(candidate_id => ({ candidate_id, snapshot: candidates.find(c => c.id === candidate_id), covered: false, position: savedBrief.candidate_ids.indexOf(candidate_id) }))
      }
      await route.fulfill({ json: composition })
    })
    await page.route(`**/api/compositions/${compId}/generate`, (route) => {
      generationCalls++
      return route.fulfill({ json: { draft_id: draftId } })
    })
    await page.route(`**/api/drafts/${draftId}`, (route) =>
      route.fulfill({
        json: {
          id: draftId,
          title: composition.title || 'Combined analysis',
          content: '# ' + (composition.title || 'Combined analysis') + '\n\nA sourced article.',
          source_url: null,
          status: 'pending',
          composition_id: compId,
          created_at: '2026-11-13T09:00:00Z',
          extracted_facts: 'Pinned evidence',
          fact: null
        }
      })
    )
    // A single selection uses the same saved direction/experience and manual generation flow.
    await page.goto(base + '/admin/candidates')
    await page.getByRole('checkbox', { name: 'Select Evidence source 1' }).check()
    await page.getByRole('button', { name: 'Create article', exact: true }).click()
    await page.getByRole('heading', { name: 'Create article', exact: true }).waitFor()
    await page.getByRole('heading', { name: 'Selected sources (1/8)', exact: true }).waitFor()
    assert.equal(generationCalls, 0)
    assert.equal(await page.getByRole('button', { name: 'Save brief', exact: true }).isEnabled(), true)
    assert.equal(await page.getByRole('button', { name: 'Generate draft', exact: true }).isEnabled(), false)
    await page.getByRole('button', { name: 'Remove', exact: true }).click()
    // With no source left, the editor's own evidence would be needed instead.
    await page.getByText(/at least one source or your own evidence/).waitFor()
    await page.getByLabel('Search the evidence pool').fill('Evidence source 1')
    await page.getByRole('button', { name: 'Add Evidence source 1', exact: true }).click()
    await page.getByLabel('Your claim').fill('Integration, not setup, is where buyers overspend.')
    await page.getByLabel('Seen first-hand').fill('In my projects, integration needed more time than setup.')
    assert.equal(await page.getByRole('button', { name: 'Generate draft', exact: true }).isEnabled(), false)
    await page.getByLabel('Best argument against you').fill('Large buyers already have connectors.')
    await page.getByRole('button', { name: 'Save brief', exact: true }).click()
    await page.getByText('Brief saved', { exact: true }).waitFor()
    assert.deepEqual(savedBrief.candidate_ids, [ids[0]])
    assert.match(savedBrief.personal_experience, /my projects/)
    assert.equal(generationCalls, 0)
    // A weak claim stops once with the reason; pressing again goes ahead.
    verdict = 'too_safe'
    await page.getByRole('button', { name: 'Generate draft', exact: true }).click()
    await page.getByRole('heading', { name: /Too safe/ }).waitFor()
    assert.equal(generationCalls, 0)
    fs.mkdirSync('work/claim-first', { recursive: true })
    await page.screenshot({ path: 'work/claim-first/checked.png', fullPage: true })
    await page.getByRole('button', { name: 'Generate anyway', exact: true }).click()
    await page.waitForURL(`**/admin/drafts/${draftId}`)
    assert.equal(generationCalls, 1)
    await page.getByRole('button', { name: 'Approve & publish', exact: true }).waitFor()

    generationCalls = 0
    savedBrief = null
    await page.goto(base + '/admin/candidates')
    await page.getByRole('heading', { name: 'Evidence pool', exact: true }).waitFor()
    await page.getByRole('checkbox', { name: 'Select Evidence source 1' }).check()
    await page.getByRole('checkbox', { name: 'Select Evidence source 2' }).check()
    await page.getByRole('button', { name: 'Combine selected' }).click()
    await page.getByRole('heading', { name: 'Create article', exact: true }).waitFor()
    assert.equal(generationCalls, 0)
    verdict = 'arguable'
    checkCalls = 0
    await page.getByLabel('Your claim').fill('Integration costs more than the engine.')
    await page.getByLabel('Seen first-hand').fill('In my own projects, workflow integration took more effort than the translation engine setup.')
    await page.getByLabel('Best argument against you').fill('Connectors keep getting better.')
    await page.getByRole('button', { name: 'Save brief', exact: true }).click()
    await page.getByText('Brief saved', { exact: true }).waitFor()
    assert.equal(generationCalls, 0)
    assert.match(savedBrief.personal_experience, /my own projects/)
    await page.getByRole('button', { name: 'Generate draft', exact: true }).click()
    await page.waitForURL(`**/admin/drafts/${draftId}`)
    assert.equal(generationCalls, 1)
    assert.equal(await page.locator('.digest-popup__overlay').count(), 0)
    await page.getByRole('button', { name: 'Approve & publish', exact: true }).waitFor()
    assert.equal(await page.locator('#edit-fact').count(), 0)
    assert.equal(checkCalls, 1, 'an arguable claim goes straight on to the draft')
    // An article can start from the claim alone, with the editor's own evidence and no source.
    generationCalls = 0
    // The old tab address still works, and leads to its own page now.
    await page.goto(base + '/admin/candidates?tab=compositions')
    await page.waitForURL(/\/admin\/claims/)
    await page.getByRole('link', { name: 'Unfinished argument', exact: true }).waitFor()
    assert.equal(await page.getByRole('link', { name: 'Live argument', exact: true }).isVisible(), false)
    await page.getByRole('heading', { name: 'My topics', exact: true }).waitFor()
    await page.getByRole('button', { name: 'Start from your claim', exact: true }).click()
    await page.getByRole('heading', { name: 'Selected sources (0/8)', exact: true }).waitFor()
    await page.screenshot({ path: 'work/claim-first/empty.png', fullPage: true })
    await page.getByLabel('Your claim').fill('The 80% saving is a sales number.')
    await page.getByLabel('Seen first-hand').fill('A client budget shrank far less once review was added.')
    await page.getByLabel('Best argument against you').fill('Low-risk content is never reviewed.')
    assert.equal(await page.getByRole('button', { name: 'Generate draft', exact: true }).isEnabled(), false)
    await page.getByLabel('Your own evidence').fill('Budget notes: 15.7% saved over the year.')
    await page.getByRole('button', { name: 'Generate draft', exact: true }).click()
    await page.waitForURL(`**/admin/drafts/${draftId}`)
    assert.equal(generationCalls, 1)
    assert.deepEqual(savedBrief.candidate_ids, [])
    assert.match(savedBrief.own_evidence, /15.7%/)
    // Public wire entries lead to their published analysis and keep original attribution.
    await page.goto(base + '/fact-flow')
    await page
      .getByRole('link', { name: 'A sourced industry announcement.', exact: true })
      .waitFor()
    assert.equal(
      await page
        .getByRole('link', { name: 'A sourced industry announcement.', exact: true })
        .getAttribute('href'),
      '/analysis/combined-analysis/'
    )
    assert.equal(await page.locator('[id="10000000-0000-4000-8000-000000000001"]').getByRole('link', {name:'Source: Primary source ↗', exact:true}).getAttribute('href'), 'https://example.test/announcement')
    await page.getByText('2 supporting sources', { exact: true }).click()
    await page.getByRole('link', { name: 'Industry publication ↗', exact: true }).waitFor()
    const rss = await context.request.get(base + '/fact-flow/feed.xml')
    assert.equal(rss.status(), 200)
    const xml = await rss.text()
    assert.match(xml, /<link>https:\/\/locreport.com\/analysis\/combined-analysis\/<\/link>/)
    assert.match(xml, /<guid isPermaLink="false">https:\/\/locreport.com\/fact-flow#10000000-0000-4000-8000-000000000001<\/guid>/)
    await page.goto(base + '/')
    assert.equal(await page.getByRole('link', { name: 'A sourced industry announcement.', exact: true }).getAttribute('href'), '/analysis/combined-analysis/')
    assert.equal(await page.getByRole('link', { name: 'Original source ↗', exact: true }).first().getAttribute('href'), 'https://example.test/announcement')
    assert.equal(errors.length, 0, errors.join('\n'))
    console.log(
      'Browser checks passed: single/multiple/no sources, required claim fields, claim check → explicit pending drafts, manual publication boundary and sourced Fact Flow.'
    )
    await context.close()
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
