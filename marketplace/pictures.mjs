// node marketplace/pictures.mjs: draws the listing pictures from the real sidebar with invented data.
// Needs Playwright and an installed Chromium in CHROMIUM_PATH, like dev/shots.mjs. Never packaged.
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { agents, run, scenes } from '../dev/sample.ts'
import { serve } from '../dev/serve.mjs'
import { buildProposal } from '../panel/start/proposal.ts'

const english = {
  'CSV取り込み': 'CSV import', 'CSV 取り込みの再開': 'Resume a CSV import',
  '途中で止まっても、同じ行が二重に登録されない取り込みにする。': 'An interrupted import never stores the same row twice.',
  'CSV の取り込みを、途中で止まっても重複なく再開できるようにする': 'Resume an interrupted CSV import without duplicates',
  'CSV の列名を読み取る': 'Read the CSV column names', '取り込み画面の下書きを作る': 'Draft the import screen',
  '重複した行を見つける': 'Find duplicate rows', '中断したところから再開する': 'Resume from the last stored row',
  'エラーの行を一覧で見せる': 'List the rows with errors', '100件の取り込みを通しで確かめる': 'Import all 100 rows end to end',
  '取り込み履歴を保存する': 'Save the import history', '履歴から取り込みを取り消す': 'Undo an import from the history',
  'CSV 取り込みの進行': 'CSV import', 'ミナト': 'Minato', 'ソラ': 'Sora', 'ハル': 'Haru',
}
const say = (data, lang) => JSON.parse(JSON.stringify(data), (_, value) => lang === 'en' && typeof value === 'string' ? english[value] ?? value : value)

// States that the plugin can really reach: a resting coordinator has no time, and a report is its next turn.
const working = () => {
  const team = run()
  const board = scenes.working()
  const [minato, sora, haru] = team.members
  return { ...board,
    runs: [{ ...team, coordinator: { ...team.coordinator, agent: 'claude', model: 'opus', state: 'idle', since: null },
      members: [{ ...minato, model: 'sonnet' }, { ...sora, agent: 'claude', model: 'sonnet' }, { ...haru, model: 'opus' }] }],
    next: { code: 'review-report', owner: 'coordinator', member: 'd-3', nodes: ['T-03'] } }
}
// A check that is due comes before new work, so here it has passed.
const ready = () => {
  const board = scenes.ready()
  const tasks = board.project.tasks.map((task) => task.state === 'awaiting-check' ? { ...task, state: 'verified' } : task)
  return { ...board, project: { ...board.project, tasks } }
}
// The proposal comes from the code that makes the real ones.
const proposal = (lang) => {
  const { title, goal, progress, tasks, models } = say(ready().project, lang)
  return buildProposal({ id: 'ws-a', name: '', branch: '', path: '/sample', isLocal: true }, { state: 'ready', facts: {
    root: '/sample', runtime: '/sample', context: { id: 'sample', planId: 'sample', planRevision: 1, graphVersion: 1 },
    lifecycle: 'active', title, goal, progress, tasks, models, serial: [], pendingAudits: [], checkable: [], blockers: [], closureReady: false,
    groups: [{ ids: ['T-04', 'T-05'], joinGate: 'T-06', isolation: 'separate-worktrees' }],
  } }, false, 3, '/sample', (text) => text)
}

const { server, url } = await serve()
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const image = (data) => `data:image/png;base64,${data.toString('base64')}`

async function sidebar(scene, lang, { width, height }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
  const board = say(scene === 'start' ? ready() : working(), lang)
  await page.goto(`${url}?theme=light&lang=${lang}`)
  await page.evaluate(([board, proposal, agents]) => {
    sim.answers = { ...sim.answers, 'crew.board': () => board, 'crew.proposal': () => proposal, 'crew.agents': () => ({ agents }) }
  }, [board, proposal(lang), agents])
  await page.locator('[data-act=refresh]').first().click()
  if (scene === 'start') {
    await page.locator('[data-act=start]').first().click()
    await page.locator('[data-act=launch]:not([aria-disabled])').waitFor()
  } else await page.locator('[data-member=d-3]').waitFor()
  await page.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0) })
  await page.mouse.move(0, 0)
  const data = await page.screenshot()
  await page.close()
  return image(data)
}

async function picture(name, [width, height], body) {
  const page = await browser.newPage({ viewport: { width, height } })
  await page.setContent(`<style>
    * { box-sizing: border-box; margin: 0 }
    body { width: ${width}px; height: ${height}px; overflow: hidden; font: 500 30px/1.4 system-ui, "Hiragino Sans", sans-serif; color: #18263d }
    img { display: block } figure img { border-radius: 20px 20px 0 0; mask-image: linear-gradient(#000 96%, transparent) }
  </style>${body}`)
  await page.screenshot({ path: fileURLToPath(new URL(name, import.meta.url)) })
  await page.close()
}

async function screenshot(name, lang, size, labels) {
  const panel = { width: 372, height: (size[1] - 110) / 2 }
  const shots = await Promise.all(['team', 'start'].map((scene) => sidebar(scene, lang, panel)))
  await picture(name, size, `<body style="background:#e9eef6"><main style="display:flex;justify-content:center;gap:54px;padding-top:34px">
    ${shots.map((shot, index) => `<figure><figcaption style="height:76px;padding-left:4px;font-weight:650">${labels[index]}</figcaption><img src="${shot}" width="744"></figure>`).join('')}</main>`)
}

const icon = image(await readFile(new URL('icon.png', import.meta.url)))
await Promise.all([
  screenshot('board-ja.png', 'ja', [1653, 1538], ['動いているチーム', '始める前に確認する案']),
  screenshot('board-en.png', 'en', [1653, 1570], ['A team at work', 'A proposal to review before the start']),
  (async () => {
    const shots = await Promise.all(['team', 'start'].map((scene) => sidebar(scene, 'en', { width: 340, height: 373 })))
    await picture('cover.png', [1600, 1000], `<body style="background:linear-gradient(135deg,#0f1830 30%,#2b46a8)">
      <header style="display:flex;justify-content:center;align-items:center;gap:36px;padding:66px 0 60px;color:#fff">
        <img src="${icon}" width="130" style="border-radius:32px"><div><h1 style="font-size:92px;line-height:1;letter-spacing:-3px">Pyramid Crew</h1>
        <p style="margin-top:14px;font-size:34px;color:#bcd6ff">See your team and start the next one in Orca</p></div></header>
      <main style="display:flex;justify-content:center;gap:40px">${shots.map((shot) => `<figure><img src="${shot}" width="680" style="mask-image:none"></figure>`).join('')}</main>`)
  })(),
])
await browser.close()
server.close()
