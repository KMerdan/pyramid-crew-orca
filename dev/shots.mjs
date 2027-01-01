// node dev/shots.mjs <folder>: pictures of the main states, for a person to look at.
import { chromium } from 'playwright'
import { serve } from './serve.mjs'

const out = process.argv[2]
const { server, url } = await serve()
// CHROMIUM_PATH: an installed Chromium, when Playwright's own build is not downloaded.
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })

async function shot(name, { scene = name, width = 320, theme = 'dark', lang = 'ja', act } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 700 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
  await page.goto(`${url}?scene=${scene}&theme=${theme}&lang=${lang}`)
  await page.locator('main[aria-busy=false]').waitFor()
  await act?.(page)
  await page.mouse.move(0, 0)
  await page.screenshot({ path: `${out}/${name}-${width}-${theme}-${lang}.png`, fullPage: true })
  await page.close()
}

const press = (act) => (page) => page.locator(`[data-act="${act}"]`).first().click()
const openStart = async (page) => { await press('start')(page); await page.locator('.launch').waitFor() }
const startCheck = async (page) => {
  await page.evaluate(async () => { const { checkProposal } = await import('/dev/sample.ts'); sim.answers['crew.proposal'] = checkProposal })
  await openStart(page)
}
const launchAs = (answer) => async (page) => {
  await openStart(page)
  await page.evaluate(answer)
  await page.locator('[data-act=launch]').click()
  await page.locator('.notice').first().waitFor()
}

await Promise.all([
  shot('question'), shot('question', { theme: 'light', lang: 'en' }), shot('question', { width: 280 }), shot('question', { width: 620, theme: 'light' }),
  shot('working', { width: 420, theme: 'light' }), shot('reported', { theme: 'light' }), shot('stuck'), shot('idle'), shot('idle', { width: 280, theme: 'light', lang: 'en' }),
  shot('guide', { scene: 'idle', theme: 'light', act: async (page) => {
    await page.evaluate(() => { sim.answers['crew.open'] = () => ({ shown: 'workspace' }) })
    await page.locator('.member').nth(1).click()
    await page.locator('.guide').waitFor()
  } }),
  shot('stalled'), shot('stalled', { theme: 'light', lang: 'en', act: press('dismiss-ask') }), shot('stalled-elsewhere', { lang: 'en' }), shot('stalled-elsewhere', { width: 280, theme: 'light' }),
  shot('check'), shot('check-outcome', { theme: 'light', lang: 'en' }), shot('taken', { theme: 'light' }), shot('taken', { lang: 'en' }),
  shot('archived'), shot('archived', { theme: 'light', lang: 'en' }), shot('working', { width: 240, lang: 'ja' }), shot('unreachable', { width: 240, theme: 'light', lang: 'en' }),
  shot('start-check', { scene: 'check', act: startCheck }), shot('start-check', { scene: 'check', theme: 'light', lang: 'en', act: startCheck }),
  shot('never-started', { theme: 'light', lang: 'en' }), shot('never-started', { width: 280, act: press('dismiss-ask') }),
  shot('ready', { width: 420 }),
  shot('partial'), shot('unreachable', { theme: 'light' }), shot('unreadable-with-team'), shot('complete', { theme: 'light' }), shot('old'),
  shot('no-plan'), shot('no-workspace', { theme: 'light' }), shot('missing'), shot('unreadable', { lang: 'en' }), shot('hostile', { width: 280 }),
  shot('loading', { scene: 'working', act: (page) => page.evaluate(() => { sim.held.add('crew.board'); sim.workspace('ws-b') }) }),
  shot('failed', { scene: 'working', theme: 'light', act: async (page) => {
    await page.evaluate(() => { sim.answers['crew.board'] = () => { throw new Error('lost') }; sim.workspace('ws-b') })
    await page.locator('main[aria-busy=false]').waitFor()
  } }),
  shot('uncertain'), shot('dismiss', { scene: 'uncertain', theme: 'light', act: press('dismiss-ask') }),
  shot('start', { scene: 'ready', act: openStart }), shot('start', { scene: 'ready', width: 420, theme: 'light', lang: 'en', act: openStart }),
  shot('start-prompt', { scene: 'ready', width: 280, theme: 'light', act: async (page) => { await openStart(page); await page.locator('[data-section=prompt] summary').click() } }),
  shot('start-other-agent', { scene: 'ready', act: async (page) => { await openStart(page); await page.locator('[data-field=agent]').selectOption('claude') } }),
  shot('start-stale', { scene: 'ready', act: launchAs(() => { sim.answers['crew.launch'] = () => ({ status: 'refused', code: 'stale', nodes: [] }) }) }),
  shot('start-uncertain', { scene: 'ready', theme: 'light', act: launchAs(() => { sim.answers['crew.launch'] = () => { throw new Error('lost') } }) }),
])
await browser.close()
server.close()
