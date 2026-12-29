// Homepage carousel, against the isolated fixture with FIXTURE_SCHEMA=editorial at
// build and runtime (see docs/research-workflow.md). No live database or API.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000'

;(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })
  const errors = []
  async function open(options) {
    const context = await browser.newContext(options)
    await context.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (/hydrat|did not match/i.test(message.text())) errors.push(message.text()) })
    await page.addInitScript(() => localStorage.setItem('locreport.digest', JSON.stringify({ status: 'dismissed', at: Date.now() })))
    await page.goto(base + '/', { waitUntil: 'networkidle' })
    return page
  }
  const current = page => page.locator('.editorial-home__dot').evaluateAll(dots => dots.findIndex(dot => dot.hasAttribute('aria-current')))
  const reaches = (page, index) => page.waitForFunction(index =>
    document.querySelectorAll('.editorial-home__dot')[index].hasAttribute('aria-current'), index)

  async function rotation() {
    const page = await open({ viewport: { width: 1440, height: 1000 } })
    assert.equal(await page.locator('.editorial-home__slide').count(), 3)
    const hrefs = await page.locator('.editorial-home__slide .editorial-home__headline a').evaluateAll(links => links.map(link => link.getAttribute('href')))
    assert.deepEqual(hrefs.map(href => href.split('/')[1]).sort(), ['analysis', 'briefs', 'reports'], 'one story of each type')
    for (const href of hrefs) assert.equal(await page.locator(`.editorial-home__card a[href="${href}"]`).count(), 0, `${href} is not repeated in the grid`)
    assert.equal(await page.locator('h1').count(), 1)
    assert.equal(await page.locator('.editorial-home__slide:not([inert])').count(), 1, 'only the visible story is focusable')
    await page.mouse.move(5, 5)
    await reaches(page, 1)
    // A resting pointer holds the story.
    await page.locator('.editorial-home__track').hover()
    await page.waitForTimeout(8500)
    assert.equal(await current(page), 1, 'hover pauses rotation')
    await page.mouse.move(5, 5)
    await reaches(page, 2)
    await reaches(page, 0)
    await page.context().close()
  }

  async function takeover() {
    const page = await open({ viewport: { width: 1440, height: 1000 } })
    await page.locator('.editorial-home__dot').nth(2).click()
    await reaches(page, 2)
    await page.mouse.move(5, 5)
    await page.waitForTimeout(8500)
    assert.equal(await current(page), 2, 'choosing a story stops rotation')
    await page.getByRole('button', { name: 'Start rotation' }).click()
    await page.mouse.move(5, 5)
    await reaches(page, 0)
    await page.getByRole('button', { name: 'Pause rotation' }).click()
    // A filter shows one lead story; All brings the carousel back.
    await page.locator('.content-filters a', { hasText: 'Briefs' }).click()
    await page.locator('.editorial-home__carousel').waitFor({ state: 'detached' })
    assert.equal(await page.locator('.editorial-home__lead').count(), 1)
    await page.locator('.content-filters a', { hasText: 'All' }).click()
    await page.locator('.editorial-home__carousel').waitFor()
    await page.context().close()
  }

  async function logo() {
    const page = await open({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
    const all = await page.locator('.editorial-home__card').count()
    async function home(label) {
      await page.locator('.editorial-home__carousel').waitFor()
      await reaches(page, 0)
      await page.waitForFunction(() => location.pathname === '/' && scrollY === 0)
      assert.equal(await page.locator('.content-filters [aria-current]').innerText(), 'All', label)
      assert.equal(await page.locator('.editorial-home__card').count(), all, label)
    }
    for (const name of ['Briefs', 'Reports']) {
      await page.locator('.content-filters a', { hasText: name }).click()
      await page.locator('.editorial-home__carousel').waitFor({ state: 'detached' })
      await page.evaluate(() => scrollTo(0, 400))
      await page.locator('.site-logo').click()
      await home(`logo after ${name}`)
    }
    await page.locator('.content-filters a', { hasText: 'Analysis' }).click()
    await page.locator('.editorial-home__carousel').waitFor({ state: 'detached' })
    await page.locator('.footer-logo').click()
    await home('footer logo')
    await page.locator('.editorial-home__dot').nth(2).click()
    await reaches(page, 2)
    await page.locator('.site-logo').click()
    await home('logo from the last story')
    // As after Load More, which puts /page/2/ in the address bar without leaving the page.
    await page.evaluate(() => history.pushState(null, '', '/page/2/'))
    await page.locator('.site-logo').click()
    await home('logo from a later feed page')
    await page.context().close()
  }

  async function reducedMotion() {
    const page = await open({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
    await page.mouse.move(5, 5)
    await page.waitForTimeout(8500)
    assert.equal(await current(page), 0, 'no rotation under reduced motion')
    await page.context().close()
  }

  async function phone() {
    const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    const cdp = await page.context().newCDPSession(page)
    const box = await page.locator('.editorial-home__track').boundingBox()
    const y = Math.round(box.y + 150)
    const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === null ? [] : [{ x, y }] })
    await touch('touchStart', 320)
    for (let x = 300; x >= 60; x -= 20) {
      await touch('touchMove', x)
      await page.waitForTimeout(16)
    }
    await touch('touchEnd', null)
    await reaches(page, 1)
    await page.waitForTimeout(8500)
    assert.equal(await current(page), 1, 'a swipe moves one story and stops rotation')
    await page.context().close()
  }

  async function layout() {
    const page = await open({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
    // The worst case for the image crop: every story has a long title and summary.
    await page.evaluate(() => {
      for (const link of document.querySelectorAll('.editorial-home__slide .editorial-home__headline a')) {
        link.textContent = 'Legacy mindsets, enterprise AI buying decisions, and dynamic orchestration in localization programmes across Europe'
      }
      for (const summary of document.querySelectorAll('.editorial-home__slide .editorial-home__summary')) summary.textContent = 'Localization leaders are reassessing where language expertise fits. '.repeat(6)
      for (const fact of document.querySelectorAll('.editorial-home__updates li p + p a, .editorial-home__updates li p + p')) fact.textContent = 'A long sourced industry fact about localization. '.repeat(5)
      const facts = document.querySelector('.editorial-home__updates')
      while (facts.children.length < 3) facts.append(facts.lastElementChild.cloneNode(true))
    })
    for (const width of [1440, 1200, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 })
      await page.waitForTimeout(300)
      const seen = await page.evaluate(() => {
        const box = selector => document.querySelector(selector).getBoundingClientRect()
        const image = box('.editorial-home__image')
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          hero: Math.round(box('.editorial-home__carousel').height), fact: Math.round(box('.editorial-home__fact-flow').height),
          image: [Math.round(image.width), Math.round(image.height)],
          slides: [...document.querySelectorAll('.editorial-home__slide')].map(slide => {
            const last = slide.querySelector('.editorial-home__read').getBoundingClientRect()
            return Math.round(box('.editorial-home__controls').top - last.bottom)
          }),
        }
      })
      console.log(width, JSON.stringify(seen))
      assert.equal(seen.overflow, false, `overflow at ${width}`)
      assert.ok(seen.slides.every(gap => gap >= 0), `controls overlap a story at ${width}`)
      if (width >= 1024) assert.ok(seen.hero <= 460, `the hero grew to ${seen.hero}px at ${width}`)
      // A 1536x1024 image keeps its central 660x620 px safe area.
      const scale = Math.max(seen.image[0] / 1536, seen.image[1] / 1024)
      assert.ok(seen.image[0] / scale >= 660 && seen.image[1] / scale >= 620, `safe area is cut at ${width}`)
    }
    await page.context().close()
  }

  try {
    const results = await Promise.allSettled([rotation(), takeover(), logo(), reducedMotion(), phone(), layout()])
    for (const result of results) if (result.status === 'rejected') { console.error(result.reason); process.exitCode = 1 }
    assert.deepEqual(errors, [])
    if (!process.exitCode) console.log('Hero carousel checks passed.')
  } finally {
    await browser.close()
  }
})().catch(error => { console.error(error); process.exitCode = 1 })
