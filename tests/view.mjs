// Offline Chromium harness. All files are served from memory, including the Orca frame stand-in.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { after, before, test } from 'node:test'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const axe = require('axe-core')
const shots = process.env.CREW_SHOTS
const files = new Map()
let browser
before(async () => {
  if (shots) await mkdir(shots, { recursive: true })
  for (const name of ['index.html', 'view.js', 'snapshot.js', 'style.css']) {
    files.set('/' + name, await readFile(new URL('../view/' + name, import.meta.url)))
  }
  browser = await chromium.launch()
})
after(async () => { await browser?.close() })

const iso = offset => new Date(Date.now() + offset).toISOString().slice(0, 19) + 'Z'
const sha = value => createHash('sha256').update(value).digest('hex')
function sample(alias = 'A') {
  const workspace = 'identity:wt2:local:fixture-' + alias
  const basis = sha('basis-' + alias)
  const view = {
    schema: 'pyramid-crew-view-v1', workspace: sha(workspace), location: sha(alias).slice(0, 16),
    candidate: sha('candidate-' + alias), intent: 'INTENT-CR01', graph_version: 3, plan_revision: 1,
    lifecycle: 'active', closure_ready: false, basis, as_of: iso(0),
    tasks: [
      { id: 'TASK-101', gate: false, claimed: true, execution: 'working', verification: 'unverified', proof_gap: false },
      { id: 'GATE-201', gate: true, claimed: false, execution: 'planned', verification: 'unverified', proof_gap: false },
    ],
    summary: {
      basis, as_of: iso(-6000), chat: 'Import ' + alias, run: 'Run ' + alias,
      goal: 'CSV の取り込みを中断後に再開できるようにする',
      criteria: ['50 行目で中断しても、全 100 件を一度ずつ保存できる。', 'ID の重複と欠落をそれぞれ検出できる。'],
      members: [{ name: 'Check ' + alias, role: '独立レビュー', state: 'working', node: 'TASK-101',
        task: 'Review ' + alias, dispatch: 'Attempt 1' }],
      approval: { status: 'approved', source: 'User request', decision: '一時プロジェクトで再試行を検証する。' },
      handoff: { from: 'Orchestrator', to: 'Check ' + alias, action: '再開後の 100 件を独立に照合する。' },
      question: null, conclusion: 'Evidence ' + alias, scope: [{ node: 'TASK-101', label: 'import-' + alias + '.py' }],
    },
  }
  return { workspace, view }
}

async function open(t, fixture) {
  const page = await browser.newPage({ viewport: { width: 1030, height: 820 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    const body = files.get(url.pathname)
    if (!body || url.hostname !== '127.0.0.1') {
      errors.push('unexpected request')
      return route.abort()
    }
    const contentType = url.pathname.endsWith('js') ? 'text/javascript' : url.pathname.endsWith('css') ? 'text/css' : 'text/html'
    return route.fulfill({ body, contentType: contentType + '; charset=utf-8' })
  })
  await page.addInitScript(({ workspace, view }) => {
    const bridge = window.bridge = {
      id: workspace, view, version: 1, mode: 'connected', calls: [], delayed: [],
      focus(id) { this.id = id; this.event({ context: id ? { workspaceId: id } : null }) },
      replace(doc, version = this.version + 1) { this.view = doc; this.version = version; this.changed(this.file()) },
      file() { return { version: this.version, content: { kind: 'text', text: JSON.stringify(this.view) } } },
    }
    window.orca = {
      on(event, fn) {
        if (event !== 'workspace.changed') throw Error('unexpected subscription')
        bridge.event = fn
        fn({ context: { workspaceId: bridge.id } })
      },
      document: {
        get() {
          const doc = bridge.file()
          if (!bridge.hold) return Promise.resolve(doc)
          bridge.hold = false
          return new Promise(resolve => { bridge.delayed.push(() => resolve(doc)) })
        },
        onDidChange(fn) { bridge.changed = fn; fn(bridge.file()) },
      },
      host: {
        async call(method) {
          bridge.calls.push(method)
          if (bridge.calls.length === bridge.delayDenial) {
            return new Promise((_, reject) => bridge.delayed.push(() => reject({ code: 'capability_denied' })))
          }
          if (bridge.mode === 'denied' || bridge.calls.length === bridge.denyOnCall) throw { code: 'capability_denied' }
          if (bridge.mode === 'offline') throw Error('not connected')
          return { workspaceId: bridge.id }
        },
      },
    }
  }, fixture)
  await page.goto('http://127.0.0.1/index.html')
  await page.locator('.cards').waitFor()
  t.after(async () => {
    if (!page.isClosed()) {
      assert.deepEqual(await page.evaluate(() => [...new Set(bridge.calls)]), ['workspace.readContext'])
      await page.close()
    }
    assert.deepEqual(errors, [])
  })
  return page
}

async function check(page, name) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(overflow <= 0, name + ' overflow: ' + overflow)
  if (shots) await page.screenshot({ path: join(shots, name + '.png'), fullPage: true })
  if (!await page.evaluate(() => Boolean(window.axe))) await page.addScriptTag({ content: axe.source })
  const violations = await page.evaluate(async () => (await axe.run(document)).violations.map(item => [
    item.id, item.nodes.map(n => [n.target, n.failureSummary]),
  ]))
  assert.deepEqual(violations, [], name + ' ' + JSON.stringify(violations))
}

const replace = async (page, view) => {
  await page.evaluate(doc => bridge.replace(doc), view)
  await page.locator('.cards').waitFor()
}
const text = page => page.locator('main').innerText()

test('five states, old briefing, denied scope and keyboard return to the original chat', async t => {
  const fixture = sample()
  const page = await open(t, fixture)
  const { view } = fixture
  const summary = view.summary
  assert.equal(await page.locator('.cards > section').count(), 5)
  assert.equal(await page.locator('.person').count(), 2)
  assert.match(await text(page), /合同検証/)
  await check(page, 'working')
  summary.question = '再試行の前にデータを消去しますか？'
  summary.members[0].state = 'waiting'
  summary.handoff = { from: 'Check A', to: 'You', action: '再試行の手順を確認する。' }
  await replace(page, view)
  assert.match(await text(page), /返答待ち/)
  await check(page, 'waiting')
  await page.keyboard.press('Tab')
  assert.ok(await page.locator('#language:focus-visible').count())
  await page.keyboard.press('Enter')
  await page.getByText('Awaiting reply').waitFor()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await page.locator('.cards').waitFor()
  await page.keyboard.press('Tab')
  assert.ok(await page.locator('summary:focus-visible').count())
  await page.keyboard.press('Enter')
  assert.match(await text(page), /Select this chat in Orca/)
  await page.keyboard.press('Tab')
  const reference = page.getByRole('textbox', { name: 'Handoff reference' })
  assert.equal(await reference.getAttribute('readonly'), '')
  assert.ok((await reference.inputValue()).includes(view.candidate))
  assert.ok(await reference.evaluate(el => el.selectionEnd === el.value.length))
  summary.question = null
  summary.members[0].state = 'reported'
  summary.handoff = { from: 'Orchestrator', to: 'Check A', action: 'Collect the missing restart evidence.' }
  Object.assign(view.tasks[0], { execution: 'implemented', claimed: false, verification: 'pending', proof_gap: true })
  await replace(page, view)
  assert.match(await text(page), /Evidence gap/)
  assert.match(await text(page), /Awaiting verification/)
  assert.doesNotMatch(await text(page), /Verified|Verification failed/)
  await check(page, 'gap')
  summary.handoff = null
  for (const task of view.tasks) Object.assign(task, { execution: 'implemented', verification: 'passed', proof_gap: false })
  view.closure_ready = true
  view.lifecycle = 'completed'
  await replace(page, view)
  assert.match(await text(page), /Completed.*Closure criteria met/)
  await check(page, 'accepted')
  summary.as_of = iso(-3600000)
  summary.handoff = { from: 'You', to: 'Orchestrator', action: 'Do not show an old assignment' }
  await replace(page, view)
  assert.doesNotMatch(await text(page), /old assignment/)
  await page.locator('#status.stale').waitFor()
  await check(page, 'stale')
  for (const state of ['offline', 'denied']) {
    await page.evaluate(mode => { bridge.mode = mode }, state)
    await page.locator('#refresh').click()
    await page.getByText(state === 'offline' ? /Offline\./ : /access denied/).waitFor()
    assert.equal(await text(page), '')
    await check(page, state)
  }
})

test('untrusted fields stay text, missing briefing is unknown, narrow dark mode and reopen', async t => {
  const fixture = sample()
  const page = await open(t, fixture)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  fixture.view.summary.goal = '<img src=x>' + 'x'.repeat(160)
  await replace(page, fixture.view)
  assert.equal(await page.locator('img').count(), 0)
  await check(page, 'narrow-dark')
  const before = await text(page)
  await page.close()
  const reopened = await open(t, fixture)
  assert.equal(await text(reopened), before)
  const row = fixture.view
  await replace(reopened, { ...row, summary: null })
  assert.match(await text(reopened), /不明/)
  assert.equal(await reopened.locator('.person').count(), 1)
  for (const invalid of [{ ...row, unknown: 'private' }, { ...row, tasks: [] },
    { ...row, tasks: [{ ...row.tasks[0], verification: 'passed', proof_gap: true }] },
    { ...row, summary: { ...row.summary, basis: sha('stale') } },
    { ...row, summary: { ...row.summary, chat: 'run_0123456789ab' } }]) {
    await reopened.evaluate(doc => bridge.replace(doc), invalid)
    await reopened.getByText(/要約を確認/).waitFor()
    assert.equal(await text(reopened), '')
  }
})

test('verified versions survive workspace switches and ignore mismatches and denied reads', async t => {
  const A = sample('A'), B = sample('B')
  const page = await open(t, A)
  const show = async ({ workspace, view }, version) => {
    await page.evaluate(({ workspace, view, version }) => {
      if (bridge.id !== workspace) bridge.focus(workspace)
      bridge.replace(view, version)
    }, { workspace, view, version })
    await page.locator('.cards').waitFor()
    assert.ok((await text(page)).includes(view.candidate.slice(0, 12)))
  }
  const withheld = async reason => {
    await page.getByText(reason).waitFor()
    assert.equal(await text(page), '')
  }
  await show(A, 12)
  await show(B, 1)
  await show(A, 13)
  await show(B, 2)
  await page.evaluate(a => { bridge.focus(a.workspace); bridge.replace(a.view, 12) }, A)
  await withheld(/一致しません/)
  await show(A, 13)
  await page.evaluate(b => bridge.replace(b.view, 99), B)
  await withheld(/一致しません/)
  await show(A, 14)
  await show(B, 3)
  // Deny the second context read, after decoding a newer document.
  await page.evaluate(b => { bridge.denyOnCall = bridge.calls.length + 2; bridge.replace(b.view, 100) }, B)
  await withheld(/読み取り権限/)
  await show(B, 3)
  await page.evaluate(b => { bridge.delayDenial = bridge.calls.length + 2; bridge.replace(b.view, 101) }, B)
  await page.waitForFunction(() => bridge.delayed.length === 1)
  await show(B, 4)
  await page.evaluate(() => bridge.delayed.shift()())
  assert.ok((await text(page)).includes(B.view.candidate.slice(0, 12)))
})

test('A → B → A, delayed document reads through loading, outage and recovery', async t => {
  const { A, B } = process.env.CREW_CASES
    ? JSON.parse(await readFile(process.env.CREW_CASES, 'utf8')) : { A: sample('A'), B: sample('B') }
  assert.equal(A.view.intent, B.view.intent)
  assert.equal(A.view.tasks[0].id, B.view.tasks[0].id)
  assert.notEqual(A.view.candidate, B.view.candidate)
  const page = await open(t, A)
  const selected = async (alias, other, fixture) => {
    await page.locator('.cards').waitFor()
    const content = await text(page)
    assert.ok(content.includes(fixture.view.candidate.slice(0, 12)))
    for (const prefix of ['Check ', 'import-', 'Evidence ', 'Run ']) {
      assert.ok(content.includes(prefix + alias))
      assert.ok(!content.includes(prefix + other))
    }
    if (process.env.CREW_CASES) {
      assert.ok(content.includes('Confirm scope ' + alias) && !content.includes('Confirm scope ' + other))
      assert.ok(content.includes('Confirm the input for ' + alias) && !content.includes('Confirm the input for ' + other))
    }
  }
  await selected('A', 'B', A)
  await page.evaluate(() => { bridge.hold = true; document.querySelector('#refresh').click() })
  assert.equal(await text(page), '')
  await page.evaluate(b => {
    bridge.focus(b.workspace)
    bridge.hold = true
    bridge.replace(b.view)
    bridge.delayed.shift()() // A's report arrives while B is still loading.
  }, B)
  assert.equal(await text(page), '')
  await page.evaluate(() => bridge.delayed.shift()())
  await selected('B', 'A', B)
  await check(page, 'switch-b')
  await page.evaluate(() => { bridge.hold = true; document.querySelector('#refresh').click() })
  await page.evaluate(() => { bridge.mode = 'offline'; bridge.focus(null) })
  await page.getByText(/オフライン/).waitFor()
  await page.evaluate(a => {
    bridge.mode = 'connected'
    bridge.focus(a.workspace)
    bridge.replace(a.view)
  }, A)
  await selected('A', 'B', A)
  await page.evaluate(() => bridge.delayed.shift()())
  await selected('A', 'B', A)
  await check(page, 'return-a')
  await page.evaluate(b => bridge.replace(b.view), B)
  await page.getByText(/一致しません/).waitFor()
  assert.equal(await text(page), '')
  await replace(page, A.view)
  await selected('A', 'B', A)
})

if (process.env.CREW_OBSERVED) test('approved Core before and after observations with redacted Run summaries', async t => {
  const cases = JSON.parse(await readFile(process.env.CREW_OBSERVED, 'utf8'))
  for (const [name, fixture] of Object.entries(cases)) {
    const page = await open(t, fixture)
    await page.locator('#language').click()
    await page.locator('.cards').waitFor()
    const row = fixture.view.tasks[0]
    const content = await text(page)
    assert.ok(content.includes(fixture.view.summary.conclusion))
    assert.ok(content.includes(({ passed: 'Verified', pending: 'Awaiting verification', failed: 'Verification failed' })[row.verification]))
    await check(page, name)
  }
})
