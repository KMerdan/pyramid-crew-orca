import assert from 'node:assert/strict'
import { test } from 'node:test'
import { act, count, open, openStart, settled } from '../../dev/page.mjs'

test('hostile text stays text', async (t) => {
  const page = await open(t, { scene: 'hostile' })
  assert.equal(await page.evaluate(() => window.hacked), undefined)
  assert.equal(await page.locator('#main img, #main script, #head img').count(), 0)
  await page.locator('.member').nth(1).click()
  const input = await page.evaluate(() => [sim.calls.at(-1), sim.calls.filter((c) => c.name === 'crew.open').length])
  assert.match(input[0].input.key, /^<img src=x onerror/)
  assert.equal(input[1], 1)
})

test('words, order and the difference between built, reported and verified', async (t) => {
  const page = await open(t, { scene: 'question' })
  const text = await page.locator('main').innerText()
  const order = ['次にすること', '未回答の質問', 'チーム\n', '計画\n', 'これまでのチーム'].map((word) => text.indexOf(word))
  assert.ok(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1])), String(order))
  assert.equal(await page.locator('[data-section=earlier]').getAttribute('open'), null)
  assert.equal(await page.locator('[data-section="tasks:verified"]').getAttribute('open'), null)
  const shape = (state) => page.locator(`.label.task-${state} svg`).innerHTML()
  assert.notEqual(await shape('awaiting-check'), await shape('verified'))
  assert.doesNotMatch(await page.locator('body').innerText(), /run-1|d-1|launch-1|T-0\d|awaiting-check/)
})

test('a terminal opens without a hint, and a closed one is explained', async (t) => {
  const page = await open(t)
  await page.locator('[data-member=d-1] button', { hasText: 'ミナトのターミナルを開く' }).click()
  assert.deepEqual(await page.evaluate(() => sim.calls.at(-1)), { name: 'crew.open', input: { key: 'd-1' } })
  await settled(page)
  assert.equal((await page.locator('#flash').innerText()).trim(), '')
  await page.evaluate(() => { sim.answers['crew.open'] = () => ({ shown: null }) })
  await page.getByRole('button', { name: /ソラのターミナルを開く/ }).click()
  await page.locator('#flash', { hasText: '開けませんでした' }).waitFor()
})

for (const first of ['reply', 'switch']) test(`the chat to select stays readable after the switch it caused (${first} first)`, async (t) => {
  const page = await open(t, { scene: 'idle', clock: true })
  const hint = page.locator('.guide')
  await page.evaluate(async (first) => {
    const { scenes } = await import('/dev/sample.ts')
    sim.answers['crew.open'] = () => ({ shown: 'workspace' })
    sim.answers['crew.board'] = scenes.ready
    if (first === 'switch') sim.held.add('crew.open')
  }, first)
  await page.getByRole('button', { name: /ソラのワークスペースを開く/ }).click()
  if (first === 'reply') {
    await page.clock.runFor(100)
    await hint.waitFor()
  }
  await page.evaluate(() => sim.workspace('ws-b'))
  await page.evaluate(() => sim.release('crew.open'))
  await page.clock.runFor(30_000)
  assert.match(await hint.innerText(), /エラー一覧の実装/)
  assert.equal(await page.locator('[data-member]').count(), 0)
  // The next switch is the owner's own, so the hint does not follow.
  await page.evaluate(() => sim.workspace('ws-c'))
  assert.equal(await hint.count(), 0)
})

test('a hint for the same workspace ends with a later switch or by hand', async (t) => {
  const page = await open(t, { scene: 'idle', clock: true })
  await page.evaluate(() => { sim.answers['crew.open'] = () => ({ shown: 'workspace' }) })
  const open1 = async () => {
    await page.locator('[data-member=launch-1] button').click()
    await page.clock.runFor(100)
    await page.locator('.guide', { hasText: 'CSV 取り込みの進行' }).waitFor()
  }
  await open1()
  await page.getByRole('button', { name: '案内を閉じる' }).click()
  assert.equal(await page.locator('.guide').count(), 0)
  await open1()
  await page.clock.runFor(10_000)
  await page.evaluate(() => sim.workspace('ws-b'))
  assert.equal(await page.locator('.guide').count(), 0)
})

test('an unknown chat title still tells whose chat to look for', async (t) => {
  const page = await open(t, { scene: 'uncertain' })
  await page.evaluate(async () => {
    const { scenes } = await import('/dev/sample.ts')
    sim.answers['crew.open'] = () => ({ shown: 'workspace' })
    sim.answers['crew.board'] = () => { const b = scenes.uncertain(); b.runs[0].coordinator.chat = null; return b }
  })
  await act(page, 'refresh').click()
  await settled(page)
  await page.getByRole('button', { name: 'ワークスペースを開く' }).click()
  await page.locator('.guide', { hasText: '進行役のチャットを探してください' }).waitFor()
})

test('the language is remembered', async (t) => {
  const page = await open(t)
  await page.getByRole('button', { name: 'Switch to English' }).click()
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  assert.equal(await page.evaluate(() => sim.store['panel.language']), 'en')
  await page.getByText('Next step').waitFor()
  assert.match(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), /日本語/)
})

test('one press sends one launch, and only a press does', async (t) => {
  const page = await open(t, { scene: 'ready' })
  await openStart(page)
  await page.locator('[name=slots][value="4"]').check()
  await page.locator('.warnings', { hasText: '少ない人数' }).waitFor()
  await page.locator('[data-field=agent]').selectOption('claude')
  await page.locator('[data-field=model]').selectOption('opus')
  await page.keyboard.press('Enter')
  assert.equal(await count(page, 'crew.launch'), 0)
  await page.evaluate(() => sim.held.add('crew.launch'))
  await act(page, 'launch').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.evaluate(() => { const b = document.querySelector('[data-act=launch]'); b.click(); b.click() })
  assert.deepEqual(await page.evaluate(() => sim.calls.filter((c) => c.name === 'crew.launch')),
    [{ name: 'crew.launch', input: { proposalId: 'proposal-4', slots: 4, agent: 'claude', model: 'opus' } }])
  // Going back and in again must not offer a second one.
  await act(page, 'team').click()
  await act(page, 'start').click()
  assert.equal(await act(page, 'launch').getAttribute('aria-disabled'), 'true')
  await page.evaluate(() => sim.release('crew.launch'))
  await page.locator('#flash', { hasText: 'チームを始めました' }).waitFor()
  assert.equal(await count(page, 'crew.launch'), 1)
})

test('the exact prompt can be read before the launch', async (t) => {
  const page = await open(t, { scene: 'ready' })
  await openStart(page)
  await page.locator('[data-section=prompt] summary').focus()
  await page.keyboard.press('Enter')
  const expected = await page.evaluate(async () => (await import('/dev/sample.ts')).proposal(3).prompt)
  assert.equal(await page.locator('pre').evaluate((el) => el.textContent), expected)
  assert.equal(await count(page, 'crew.launch'), 0)
})

for (const code of ['no-workspace', 'remote-workspace', 'no-plan', 'core-unreadable', 'intent-inactive', 'nothing-ready', 'work-in-progress', 'team-running', 'stale', 'agent-unavailable', 'invalid']) {
  test(`refusal ${code} is explained, with a way on`, async (t) => {
    const page = await open(t, { scene: 'ready' })
    await openStart(page)
    await page.evaluate((code) => { sim.answers['crew.launch'] = () => ({ status: 'refused', code, nodes: ['T-07', 'T-99'] }) }, code)
    await act(page, 'launch').click()
    const note = page.locator('.launch .notice')
    await note.waitFor()
    assert.match(await note.innerText(), /取り込み履歴を保存する/)
    assert.ok(!(await note.innerText()).includes(code))
    assert.equal(await note.locator('button').count(), 1)
    assert.equal(await page.locator('[data-act=launch]').count(), code === 'agent-unavailable' ? 1 : 0)
    if (code === 'stale') {
      await note.locator('button').click()
      await page.locator('[data-act=launch]:not([aria-disabled])').waitFor()
      assert.equal(await count(page, 'crew.launch'), 1)
      assert.equal(await count(page, 'crew.proposal'), 2)
    }
  })
}

test('a lost launch offers a refresh and no second try', async (t) => {
  for (const how of ['reply', 'throw']) {
    const page = await open(t, { scene: 'ready' })
    await openStart(page)
    await page.evaluate((how) => { sim.answers['crew.launch'] = () => { if (how === 'throw') throw new Error('/Users/secret'); return { status: 'uncertain', launchId: 'x' } } }, how)
    await act(page, 'launch').click()
    await page.getByText('チームが動いているかもしれません').waitFor()
    assert.equal(await page.locator('[data-act=launch]').count(), 0)
    assert.doesNotMatch(await page.locator('body').innerText(), /secret/)
    await page.evaluate(async () => { const { scenes } = await import('/dev/sample.ts'); sim.answers['crew.board'] = scenes.uncertain })
    await page.getByRole('button', { name: '最新の状態を見る' }).click()
    await act(page, 'dismiss-ask').waitFor()
    assert.equal(await count(page, 'crew.launch'), 1)
  }
})

test('a lost launch is settled only after one confirmation', async (t) => {
  const page = await open(t, { scene: 'uncertain' })
  await act(page, 'dismiss-ask').click()
  assert.equal(await count(page, 'crew.dismiss'), 0)
  await act(page, 'dismiss-cancel').click()
  assert.equal(await page.locator('.confirm').count(), 0)
  await act(page, 'dismiss-ask').click()
  await page.evaluate(async () => {
    const { scenes } = await import('/dev/sample.ts')
    sim.answers['crew.dismiss'] = () => ({ dismissed: false })
    sim.answers['crew.board'] = scenes.working
  })
  await act(page, 'dismiss').dblclick()
  await page.locator('#flash', { hasText: '動いている可能性がある' }).waitFor()
  await page.locator('[data-member=d-1]').waitFor()
  assert.deepEqual(await page.evaluate(() => sim.calls.filter((c) => c.name === 'crew.dismiss')), [{ name: 'crew.dismiss', input: { launchId: 'abcdefabcdef' } }])
})

test('a dismissed launch frees the start', async (t) => {
  const page = await open(t, { scene: 'uncertain' })
  await act(page, 'dismiss-ask').click()
  await page.evaluate(async () => { const { scenes } = await import('/dev/sample.ts'); sim.answers['crew.board'] = scenes.ready })
  await act(page, 'dismiss').click()
  await page.locator('#flash', { hasText: '記録を消しました' }).waitFor()
  await act(page, 'start').waitFor()
})

test('a team whose coordinator never started it explains itself and can be cleared', async (t) => {
  const page = await open(t, { scene: 'never-started' })
  const text = await page.locator('main').innerText()
  assert.match(text, /進行役が止まっています。チャットを読んで/)
  assert.doesNotMatch(text, /返事が届きませんでした|チームの報告待ち|進行中/)
  await act(page, 'dismiss-ask').click()
  assert.equal(await count(page, 'crew.dismiss'), 0)
  await page.evaluate(async () => { const { scenes } = await import('/dev/sample.ts'); sim.answers['crew.board'] = scenes.ready })
  await act(page, 'dismiss').click()
  await act(page, 'start').waitFor()
})

test('a stalled team from elsewhere names who stopped and how to end it', async (t) => {
  const page = await open(t, { scene: 'stalled-elsewhere' })
  const text = await page.locator('main').innerText()
  assert.match(text, /ソラが止まっています。チャットを読んで/)
  assert.match(text, /誰も作業していない/)
  assert.doesNotMatch(text, /チームの報告待ち/)
  assert.match(text, /進行役のチャットを閉じてください/)
  assert.equal(await act(page, 'dismiss-ask').count(), 0)
})

test('a stalled team that was started here is cleared by its launch, after one confirmation', async (t) => {
  const page = await open(t, { scene: 'stalled' })
  await act(page, 'dismiss-ask').click()
  assert.match(await page.locator('.confirm').innerText(), /チャットは止まりません。[^]*二重に/)
  assert.equal(await count(page, 'crew.dismiss'), 0)
  // A refresh in between must not lose the question.
  await act(page, 'refresh').click()
  await settled(page)
  await page.evaluate(async () => { const { scenes } = await import('/dev/sample.ts'); sim.answers['crew.board'] = scenes.ready })
  await act(page, 'dismiss').click()
  await page.locator('#flash', { hasText: '記録を消しました' }).waitFor()
  await act(page, 'start').waitFor()
  assert.deepEqual(await page.evaluate(() => sim.calls.filter((c) => c.name === 'crew.dismiss')), [{ name: 'crew.dismiss', input: { launchId: 'launch-1' } }])
})

test('a workspace switch clears the board at once and drops the late reply', async (t) => {
  const page = await open(t)
  await page.evaluate(() => sim.held.add('crew.board'))
  await act(page, 'refresh').click()
  const cleared = await page.evaluate(async () => {
    const { scenes } = await import('/dev/sample.ts')
    sim.held.delete('crew.board')
    sim.answers['crew.board'] = () => ({ ...scenes.ready(), workspace: { id: 'ws-b', name: '別の場所', branch: 'main' } })
    sim.workspace('ws-b')
    return document.body.innerText
  })
  assert.doesNotMatch(cleared, /ミナト|CSV/)
  await page.getByText('別の場所').waitFor()
  // The reply for the old workspace comes last.
  await page.evaluate(() => sim.release('crew.board'))
  await settled(page)
  const text = await page.locator('body').innerText()
  assert.match(text, /別の場所/)
  assert.doesNotMatch(text, /ミナト/)
})

test('late proposal and launch replies do not cross a switch', async (t) => {
  const page = await open(t, { scene: 'ready' })
  await openStart(page)
  await page.evaluate(() => sim.held.add('crew.launch'))
  await act(page, 'launch').click()
  await page.evaluate(() => sim.workspace('ws-b'))
  await page.locator('main[aria-busy=false]').waitFor()
  await page.evaluate(() => sim.release('crew.launch'))
  await settled(page)
  assert.equal((await page.locator('#flash').innerText()).trim(), '')
  await page.evaluate(() => sim.held.add('crew.proposal'))
  await act(page, 'start').click()
  await page.evaluate(() => sim.workspace('ws-c'))
  await page.evaluate(() => sim.release('crew.proposal'))
  await settled(page)
  assert.equal(await page.locator('[data-act=launch]').count(), 0)
})

test('only the last number of seats decides the proposal', async (t) => {
  const page = await open(t, { scene: 'ready' })
  await openStart(page)
  await page.evaluate(() => sim.held.add('crew.proposal'))
  await page.locator('[name=slots][value="2"]').check()
  await page.evaluate(() => sim.held.delete('crew.proposal'))
  await page.locator('[name=slots][value="4"]').check()
  await page.locator('.warnings', { hasText: '少ない人数' }).waitFor()
  await page.evaluate(() => sim.release('crew.proposal'))
  await settled(page)
  assert.match(await page.locator('.warnings').innerText(), /少ない人数/)
})

test('a terminal event of the same workspace keeps scroll, focus and sections', async (t) => {
  const page = await open(t)
  await page.locator('[data-section="tasks:verified"] summary').click()
  await page.locator('[data-section="tasks:blocked"] summary').click()
  await page.evaluate(() => scrollTo(0, 400))
  await page.locator('[data-member=d-2] button').focus()
  const top = await page.evaluate(() => scrollY)
  assert.ok(top > 100)
  const before = await count(page, 'crew.board')
  await page.evaluate(async () => {
    const { scenes } = await import('/dev/sample.ts')
    sim.answers['crew.board'] = () => { const b = scenes.working(); b.runs[0].members[1].state = 'waiting'; return b }
    sim.workspace('ws-a')
  })
  await page.locator('[data-member=d-2][data-state=waiting]').waitFor()
  assert.equal(await count(page, 'crew.board'), before + 1)
  assert.equal(await page.evaluate(() => scrollY), top)
  assert.equal(await page.evaluate(() => document.activeElement.closest('[data-member]')?.dataset.member), 'd-2')
  assert.equal(await page.locator('[data-section="tasks:verified"]').getAttribute('open'), '')
  assert.equal(await page.locator('[data-section="tasks:blocked"]').getAttribute('open'), null)
  assert.deepEqual(await page.locator('.changed').evaluateAll((all) => all.map((el) => el.dataset.member)), ['d-2'])
})

test('refreshes on crew.changed and every 20 seconds while visible', async (t) => {
  const page = await open(t, { clock: true })
  await page.clock.runFor(1000)
  const base = await count(page, 'crew.board')
  await page.evaluate(() => sim.emit('crew.changed', { at: Date.now() }))
  await page.clock.runFor(100)
  assert.equal(await count(page, 'crew.board'), base + 1)
  await page.clock.runFor(20_000)
  assert.equal(await count(page, 'crew.board'), base + 2)
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }) })
  await page.clock.runFor(60_000)
  assert.equal(await count(page, 'crew.board'), base + 2)
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false }); document.dispatchEvent(new Event('visibilitychange')) })
  await page.clock.runFor(100)
  assert.equal(await count(page, 'crew.board'), base + 3)
})

test('a failed refresh keeps the board and says it is old', async (t) => {
  const page = await open(t)
  await page.evaluate(() => { sim.answers['crew.board'] = () => { throw new Error('/Users/secret') } })
  await act(page, 'refresh').click()
  await page.getByText('最新の状態ではありません').waitFor()
  assert.match(await page.locator('main').innerText(), /ミナト/)
  await page.evaluate(() => sim.workspace('ws-b'))
  await page.getByText('状況を読み込めませんでした').waitFor()
  assert.doesNotMatch(await page.locator('body').innerText(), /secret|ミナト/)
})

test('loading is its own state', async (t) => {
  const page = await open(t)
  await page.evaluate(() => { sim.held.add('crew.board'); sim.workspace('ws-b') })
  await page.getByText('読み込んでいます').waitFor()
  assert.equal(await page.locator('main').getAttribute('aria-busy'), 'true')
})

test('the title keeps the focus when the proposal arrives', async (t) => {
  const page = await open(t, { scene: 'ready' })
  await page.evaluate(() => { sim.held.add('crew.proposal') })
  await act(page, 'start').click()
  const focused = () => page.evaluate(() => document.activeElement.tagName)
  assert.equal(await focused(), 'H1')
  await page.evaluate(() => sim.release('crew.proposal'))
  await page.locator('[data-act=launch]:not([aria-disabled])').waitFor()
  assert.equal(await focused(), 'H1')
})

test('the whole start works from the keyboard', async (t) => {
  const page = await open(t, { scene: 'ready' })
  const tabTo = async (selector) => {
    for (let i = 0; i < 40; i++) {
      if (await page.evaluate((s) => document.activeElement.matches(s), selector)) return
      await page.keyboard.press('Tab')
    }
    assert.fail(`Tab never reached ${selector}`)
  }
  await tabTo('[data-act=start]')
  await page.keyboard.press('Enter')
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'H1')
  await tabTo('[name=slots]')
  await page.keyboard.press('ArrowLeft')
  await page.locator('[data-act=launch]:not([aria-disabled])').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement.value), '2')
  await tabTo('summary')
  await tabTo('[data-field=agent]')
  await tabTo('[data-act=launch]')
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none')
  await page.keyboard.press('Space')
  await page.locator('#flash', { hasText: 'チームを始めました' }).waitFor()
  assert.equal(await page.evaluate(() => sim.calls.find((c) => c.name === 'crew.launch').input.slots), 2)
})

test('reduced motion stops every animation', async (t) => {
  const page = await open(t)
  await page.evaluate(() => { sim.held.add('crew.board'); sim.workspace('ws-b') })
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
})

test('the agent of the recorded models is preselected, and another choice is warned about', async (t) => {
  const page = await open(t, { scene: 'ready' })
  await openStart(page)
  const agent = page.locator('[data-field=agent]')
  // Claude is the default in Orca, but the models belong to Codex.
  assert.equal(await agent.inputValue(), 'codex')
  assert.equal(await page.locator('.caution').count(), 0)
  await agent.selectOption('claude')
  assert.match(await page.locator('.caution').innerText(), /Codex 用のため/)
  assert.equal(await act(page, 'launch').getAttribute('aria-disabled'), null)
  await page.locator('[name=slots][value="2"]').check()
  await page.locator('[data-act=launch]:not([aria-disabled])').waitFor()
  assert.equal(await agent.inputValue(), 'claude')
  await page.evaluate(async () => {
    const { proposal } = await import('/dev/sample.ts')
    sim.answers['crew.proposal'] = ({ slots }) => ({ ...proposal(slots), host: null })
  })
  await act(page, 'team').click()
  await openStart(page)
  assert.equal(await agent.inputValue(), 'claude')
  assert.equal(await page.locator('.caution').count(), 0)
})

test('a redraw right after opening a section keeps it open', async (t) => {
  const page = await open(t)
  await page.evaluate(() => {
    document.querySelector('[data-section="tasks:verified"] summary').click()
    document.querySelector('[data-act=language]').click()
  })
  await settled(page)
  assert.equal(await page.locator('[data-section="tasks:verified"]').getAttribute('open'), '')
})

test('a lost launch that left no trace does not lock the start', async (t) => {
  const page = await open(t, { scene: 'ready' })
  await openStart(page)
  await page.evaluate(() => { sim.answers['crew.launch'] = () => { throw new Error('lost') } })
  await act(page, 'launch').click()
  await page.getByText('チームが動いているかもしれません').waitFor()
  await page.evaluate(() => sim.emit('crew.changed', { at: 0 }))
  await settled(page)
  await page.getByText('チームが動いているかもしれません').waitFor()
  await page.getByRole('button', { name: '最新の状態を見る' }).click()
  await page.locator('#flash', { hasText: 'まだ見つかりません' }).waitFor()
  await openStart(page)
  assert.equal(await count(page, 'crew.launch'), 1)
})

for (const theme of ['light', 'dark']) test(`the mark stands out from the page, ${theme}`, async (t) => {
  const page = await open(t, { theme })
  const ratio = await page.evaluate(() => {
    const light = (color) => {
      const canvas = document.createElement('canvas').getContext('2d')
      canvas.fillStyle = color
      canvas.fillRect(0, 0, 1, 1)
      const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
      return .2126 * r + .7152 * g + .0722 * b + .05
    }
    const [a, b] = [getComputedStyle(document.querySelector('.mark svg')).color, getComputedStyle(document.body).backgroundColor].map(light)
    return Math.max(a, b) / Math.min(a, b)
  })
  assert.ok(ratio > 3, String(ratio))
  assert.equal(await page.locator('.people .bot').count(), 4)
})
