// Buy Me a Coffee button, against the isolated fixture (see docs/research-workflow.md).
// buymeacoffee.com is stubbed: this checks our side, never the live donation page.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000'
const shots = process.env.SCREENSHOT_DIR

;(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })
  const errors = []

  async function check(name, viewport, dark) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: viewport.width < 640 })
    const donationRequests = []
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (['127.0.0.1', 'localhost'].includes(url.hostname)) return route.continue()
      if (url.hostname.endsWith('buymeacoffee.com')) {
        donationRequests.push(url.href)
        return route.fulfill({ contentType: 'text/html', body: '<p style="font:16px sans-serif;padding:24px">Stubbed donation form</p>' })
      }
      return route.abort()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    page.on('pageerror', error => errors.push(`${name}: ${error.message}`))
    await page.addInitScript(dark => {
      localStorage.setItem('locreport.digest', JSON.stringify({ status: 'dismissed', at: Date.now() }))
      if (dark) localStorage.setItem('theme', 'dark')
    }, dark)
    await page.goto(base + '/', { waitUntil: 'load' })
    if (dark) await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
    const shot = async step => { if (shots) await page.screenshot({ path: `${shots}/${name}-${step}.png` }) }

    const launcher = page.locator('.coffee__launcher')
    await page.evaluate(() => window.scrollTo(0, 900))
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.back-to-top')).opacity === '1')
    const [cup, top, weekly] = await Promise.all(['.coffee__launcher', '.back-to-top', '.digest-launcher'].map(s => page.locator(s).boundingBox()))
    assert.ok(top.y + top.height <= cup.y, `${name}: back to top sits above the cup`)
    assert.ok(weekly.x + weekly.width < cup.x, `${name}: clear of The Weekly`)
    assert.deepEqual(donationRequests, [], `${name}: nothing is requested before a press`)
    await shot('closed')

    await launcher.focus()
    await page.keyboard.press('Enter')
    const panel = page.locator('.coffee__panel')
    await panel.waitFor()
    await page.frameLocator('.coffee__panel iframe').getByText('Stubbed donation form').waitFor()
    assert.equal(donationRequests[0], 'https://www.buymeacoffee.com/widget/page/locreport?description=Support%20me%20on%20Buy%20me%20a%20coffee!&color=%235F7FFF')
    const box = await panel.boundingBox()
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width, `${name}: panel fits the screen`)
    await shot('open')
    await page.keyboard.press('Escape')
    await panel.waitFor({ state: 'hidden' })
    assert.ok(await launcher.evaluate(el => el === document.activeElement), `${name}: focus returns`)
    await launcher.click()
    await panel.waitFor()
    await page.mouse.click(5, viewport.height / 2)
    await panel.waitFor({ state: 'hidden' })
    assert.equal(donationRequests.length, 1, `${name}: reopening does not reload`)
    assert.equal(await page.locator('footer a[href="https://buymeacoffee.com/locreport"]').count(), 1)
    await page.goto(base + '/login', { waitUntil: 'load' })
    assert.equal(await page.locator('.coffee').count(), 0, `${name}: hidden on login`)
    await context.close()
  }

  await Promise.all([
    check('desktop', { width: 1440, height: 900 }, false),
    check('desktop-dark', { width: 1440, height: 900 }, true),
    check('mobile', { width: 390, height: 844 }, false),
    check('small', { width: 320, height: 568 }, false),
  ])
  assert.deepEqual(errors, [])
  await browser.close()
  console.log('coffee widget: ok')
})().catch(error => { console.error(error); process.exit(1) })
