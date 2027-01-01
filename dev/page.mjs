// Opens the real panel in Chromium against the simulated bridge. No Orca, no agent.
// CHROMIUM_PATH picks an installed browser when Playwright's own is missing.
import { after, before } from 'node:test'
import { chromium } from 'playwright'
import { serve } from './serve.mjs'

let browser
export let site
before(async () => {
  site = await serve()
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
})
after(async () => {
  await browser?.close()
  site?.server.close()
})

export async function open(t, { scene = 'working', width = 320, theme = 'dark', lang = 'ja', motion = 'reduce', clock = false } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 700 }, reducedMotion: motion })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  page.errors = []
  page.on('pageerror', (error) => page.errors.push(error.message))
  page.on('console', (entry) => entry.type() === 'error' && page.errors.push(entry.text()))
  if (clock) await page.clock.install()
  await page.goto(`${site.url}?scene=${scene}&theme=${theme}&lang=${lang}`)
  if (clock) await page.clock.runFor(50)
  await page.locator('main[aria-busy=false]').waitFor()
  await settled(page)
  return page
}
export const count = (page, name) => page.evaluate((name) => sim.count(name), name)
/** Lets the event loop of the page run dry, so late renders are in. */
export const settled = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))).catch(() => {})
export const act = (page, name) => page.locator(`[data-act="${name}"]`).first()
export const openStart = async (page) => {
  await act(page, 'start').click()
  await page.locator('[data-act=launch]:not([aria-disabled])').waitFor()
}
