import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import axe from 'axe-core'
import { act, open, openStart, settled, site } from '../../dev/page.mjs'

async function audit(page, where) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(wide <= 0, `${where}: ${wide}px too wide`)
  // Nothing may be cut off silently either, apart from text with an ellipsis and scroll areas.
  const cut = await page.evaluate(() => Array.from(document.querySelectorAll('body *')).filter((el) => {
    const box = el.getBoundingClientRect()
    return box.width && !el.closest('svg, .sr, pre, .place') && box.right > innerWidth + 1
  }).map((el) => el.className || el.tagName))
  assert.deepEqual(cut, [], where)
  if (!await page.evaluate(() => 'axe' in window)) await page.evaluate(axe.source)
  const { violations } = await page.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }))
  assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target + ' ' + n.failureSummary).join(' | ')}`), [], where)
  assert.deepEqual(page.errors, [], where)
}

const scenes = ['working', 'question', 'idle', 'stalled', 'stalled-elsewhere', 'never-started', 'check', 'check-outcome', 'taken', 'archived', 'stuck', 'reported', 'ready', 'uncertain', 'complete', 'partial', 'unreachable', 'no-workspace',
  'remote', 'no-plan', 'unreadable', 'unreadable-with-team', 'missing', 'old', 'hostile']
describe('layout', { concurrency: 4 }, () => {
for (const width of [280, 320, 420, 620]) for (const theme of ['light', 'dark']) for (const lang of ['ja', 'en']) {
  test(`fits and is accessible at ${width}px, ${theme}, ${lang}`, async (t) => {
    const page = await open(t, { width, theme, lang })
    for (const scene of scenes) {
      await page.goto(`${site.url}?scene=${scene}&theme=${theme}&lang=${lang}`)
      await page.locator('main[aria-busy=false]').waitFor()
      await settled(page)
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true }))
      if (['uncertain', 'never-started', 'stalled'].includes(scene)) await act(page, 'dismiss-ask').click()
      if (scene === 'idle' || scene === 'hostile') {
        await page.evaluate(() => { sim.answers['crew.open'] = () => ({ shown: 'workspace' }) })
        await page.locator('.member').nth(1).click()
        await page.locator('.guide').waitFor()
      }
      await audit(page, `${scene} ${width} ${theme} ${lang}`)
    }
    await page.goto(`${site.url}?scene=ready&theme=${theme}&lang=${lang}`)
    await openStart(page)
    await page.locator('[data-section=prompt] summary').click()
    await page.locator('[data-field=agent]').selectOption('claude')
    await audit(page, 'start')
    await page.evaluate(async () => {
      const { hostileProposal } = await import('/dev/sample.ts')
      sim.answers['crew.proposal'] = hostileProposal
    })
    await page.locator('[name=slots][value="2"]').check()
    await page.locator('pre', { hasText: 'onerror' }).waitFor()
    await audit(page, 'hostile start')
    await page.evaluate(() => { sim.answers['crew.launch'] = () => ({ status: 'refused', code: 'work-in-progress', nodes: ['T-07', 'T-99'] }) })
    await act(page, 'launch').click()
    await page.locator('.launch .notice').waitFor()
    await audit(page, 'refused')
  })
}
for (const lang of ['ja', 'en']) test(`the header stays on one line at 240px, ${lang}`, async (t) => {
  const page = await open(t, { width: 240, lang, scene: 'unreachable' })
  const lines = await page.evaluate(() => ['.mark', '[data-act=language]'].map((name) => {
    const range = document.createRange()
    range.selectNodeContents([...document.querySelector(name).childNodes].at(-1))
    return range.getClientRects().length
  }))
  assert.deepEqual(lines, [1, 1])
  await audit(page, `240 ${lang}`)
})
})
