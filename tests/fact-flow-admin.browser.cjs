// Needs the fixture started with FIXTURE_EXTRA_FACTS=450 (see docs/research-workflow.md).
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs')
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000'
;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
    await context.route('**/*', r => ['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort())
    assert.equal((await context.request.get(base + '/api/facts')).status(), 401, 'fact list is admin only')
    const now = Math.floor(Date.now() / 1000), user = { id: '90000000-0000-4000-8000-000000000001', email: 'editor@example.test', aud: 'authenticated', role: 'authenticated' }
    const b64 = v => Buffer.from(JSON.stringify(v)).toString('base64url')
    const token = [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: user.id, email: user.email, aud: user.aud, role: user.role, iat: now, exp: now + 3600 }), 'fixture'].join('.')
    await context.addCookies([{ name: 'sb-127-auth-token', url: base, value: 'base64-' + b64({ access_token: token, refresh_token: 'fixture-refresh', expires_at: now + 3600, expires_in: 3600, token_type: 'bearer', user }) }])
    assert.equal((await context.request.get(base + '/api/facts?after=x,y&after_id=z')).status(), 400, 'malformed cursors are refused')
    const page = await context.newPage(), errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(15000)
    await page.goto(base + '/admin/fact-flow', { waitUntil: 'networkidle' })
    const cards = page.locator('.fact-flow-card'), filter = name => page.locator('.fact-flow-filters button', { hasText: name })
    const more = page.getByRole('button', { name: 'Load more', exact: true })
    const loaded = async n => { await page.waitForFunction(n => document.querySelectorAll('.fact-flow-card').length === n, n) }
    assert.deepEqual(await page.locator('.fact-flow-filters button span').allTextContents(), ['1', '362', '90', '0', '453'])
    assert.equal(await cards.count(), 1)

    const rejectAll = page.getByRole('button', { name: 'Reject all pending', exact: true })
    await rejectAll.click()
    await page.getByText('Reject all 1 pending facts?').waitFor()
    fs.mkdirSync('work/admin-preview', { recursive: true })
    await page.screenshot({ path: 'work/admin-preview/fact-flow-reject-all.png' })
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    assert.equal(await cards.count(), 1, 'cancelling rejects nothing')

    await filter('rejected').click(); await loaded(90)
    assert.equal(await more.count(), 0)
    // Rejected facts already in memory reach further back than the first "all" page: no gap may show.
    await filter('all').click(); await loaded(100)
    fs.mkdirSync('work/admin-preview', { recursive: true })
    await page.screenshot({ path: 'work/admin-preview/fact-flow-counts.png' })
    await more.scrollIntoViewIfNeeded()
    await page.screenshot({ path: 'work/admin-preview/fact-flow-load-more.png' })
    for (const n of [200, 300, 400, 453]) { await more.click(); await loaded(n) }
    assert.equal(await more.count(), 0)
    const texts = await cards.evaluateAll(list => list.map(c => c.getAttribute('aria-label')))
    assert.equal(new Set(texts).size, 453, 'every fact appears once')

    await filter('pending').click(); await loaded(1)
    await page.getByRole('button', { name: 'Publish fact', exact: true }).click(); await loaded(0)
    assert.deepEqual(await page.locator('.fact-flow-filters button span').allTextContents(), ['0', '363', '90', '0', '453'])
    assert.equal(await rejectAll.count(), 0, 'no button without pending facts')

    // Put the seeded fact back to pending, then reject it with the button.
    assert.ok((await context.request.patch(base + '/api/facts/10000000-0000-4000-8000-000000000003', { data: { status: 'pending' } })).ok())
    await page.reload({ waitUntil: 'networkidle' }); await loaded(1)
    await rejectAll.click()
    await page.getByRole('button', { name: 'Yes, reject all', exact: true }).click(); await loaded(0)
    assert.deepEqual(await page.locator('.fact-flow-filters button span').allTextContents(), ['0', '362', '91', '0', '453'])
    await filter('rejected').click(); await loaded(91)
    assert.deepEqual(errors, [])
    console.log('Fact Flow admin paging checks passed')
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
