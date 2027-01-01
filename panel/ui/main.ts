import type { Board, CrewEvents, CrewRequests } from '../protocol.ts'
import { logo } from './art.ts'
import { button, glyph, html, svg, type Markup, type Sections } from './markup.ts'
import { findMember, live, maybeOpen, nextSentence, planProblem, screen, titleOf, who } from './model.ts'
import { startView, type Start } from './start.ts'
import { notice, teamView } from './team.ts'
import { clock, locale, problem, refusal, setLanguage, t } from './words.ts'

const POLL_MS = 20_000
/** A worker that keeps sending an old board is as stale as one that does not answer. */
const STALE_MS = 90_000
const LANGUAGE = 'panel.language'

const el = (id: string) => document.getElementById(id)!
const head = el('head'), flash = el('flash'), main = el('main'), foot = el('foot')

// One workspace at a time. epoch rises on every switch, and a reply that
// belongs to an older epoch is dropped, whatever it says.
let epoch = 0
let scope: string | null | undefined
let board: Board | null = null
let failed = false
let loading = false
let again = false
let reading = new AbortController()

let start: Start | null = null
let showStart = false
let proposalTurn = 0
/** The owner asked what became of a lost launch. The next board answers, whatever it says. */
let recheck = false
let dismiss: { id: string; sending: boolean } | null = null
let message: { tone: 'info' | 'warn'; text: string } | null = null
/**
 * Which chat to select in the workspace that was just opened. It survives the one
 * switch it caused, and no other. name is null for the coordinator.
 */
let guide: { name: string | null; chat: string | null; until: number } | null = null
const sections: Sections = new Map()

function request<K extends keyof CrewRequests>(name: K, input: CrewRequests[K]['input'], options: { signal?: AbortSignal; timeoutMs?: number } = {}) {
  return orca.plugin.request<string>(name, input, options) as unknown as Promise<CrewRequests[K]['output']>
}

// ---- drawing

const drawn = new Map<HTMLElement, string>()

/** Replaces a region only when its content differs, and puts the focus back. */
function paint(region: HTMLElement, markup: Markup | '') {
  const value = markup && markup.value
  if (drawn.get(region) === value) return
  drawn.set(region, value)
  const active = document.activeElement
  const held = active instanceof HTMLElement && region.contains(active) ? active : null
  const top = window.scrollY
  const code = region.querySelector('pre')?.scrollTop ?? 0
  region.innerHTML = value
  if (held) {
    // A title has no key of its own. It gets the focus back as the fallback.
    const same = Array.from(region.querySelectorAll<HTMLElement>('[data-focus]')).find((item) => item.dataset.focus === held.dataset.focus)
    ;(same ?? region.querySelector<HTMLElement>('h1'))?.focus({ preventScroll: true })
  }
  const pre = region.querySelector('pre')
  if (pre) pre.scrollTop = code
  window.scrollTo(0, top)
}

const blank = (title: string, body: string, action: unknown = '', icon = 'info') =>
  html`<section class="blank">${glyph(icon)}<h1 tabindex="-1">${title}</h1><p>${body}</p>${action}</section>`

const reload = () => button('refresh', html`${glyph('rotate')}${t('更新する', 'Refresh')}`, { arg: 'page', style: 'cta' })

function content(): Markup {
  if (!board) return failed
    ? blank(t('状況を読み込めませんでした', 'The status could not be loaded'), t('Pyramid Crew から返事がありません。少し待ってから更新してください。直らないときは、Orca の設定でこのプラグインが有効か確認してください。', 'Pyramid Crew did not answer. Wait a moment, then refresh. If that does not help, check that the plugin is enabled in Orca’s settings.'), reload(), 'conflict')
    : html`<section class="blank"><span class="wait">${glyph('rotate')}</span><h1 tabindex="-1">${t('読み込んでいます…', 'Loading…')}</h1><p>${t('チームと計画の状況を確認しています。', 'Checking the team and the plan.')}</p></section>`
  const first = (code: Parameters<typeof problem>[0], icon = 'conflict') => blank(problem(code).title, problem(code).body, reload(), icon)
  // The other problems of a full-page state stay visible below it.
  const rest = (shown?: string) => board!.problems.filter((code) => code !== shown && code !== 'models-unknown').map((code) => notice('warn', problem(code).title, problem(code).body))
  switch (screen(board)) {
    case 'no-workspace':
      return blank(t('ワークスペースを選んでください', 'Choose a workspace'), t('Orca でワークスペースを開くと、そのチームと計画がここに表示されます。', 'Open a workspace in Orca to see its team and plan here.'), '', 'layers')
    case 'remote':
      return first('remote-workspace')
    case 'missing': {
      const code = board.problems.find((p) => p === 'core-missing' || p === 'python-missing') ?? 'orca-cli-missing'
      return html`${first(code)}${rest(code)}`
    }
    case 'unreadable': {
      const code = planProblem(board)
      return html`${first(code)}${rest(code)}`
    }
    case 'no-plan':
      return html`${blank(t('まだ計画がありません', 'There is no plan yet'), t('エージェントのチャットで、やりたいことを伝えて Pyramid Task に計画づくりを頼んでください。計画ができると、ここからチームを始められます。', 'In an agent chat, describe your goal and ask Pyramid Task to plan it. Once there is a plan, you can start a team from here.'), reload(), 'flag')}${rest()}`
    case 'board':
      return teamView(board, { sections, now: Date.now(), dismiss })
  }
}

function guidance({ name, chat }: NonNullable<typeof guide>) {
  const whose = name ?? t('進行役', 'the coordinator')
  return html`<p class="guide">${glyph('chat')}<span>${chat
    ? html`${t(`${whose}のワークスペースを開きました。Orca で次のチャットを選んでください。`, `The workspace of ${whose} is open. Select this chat in Orca:`)}<b><bdi>${chat}</bdi></b>`
    : t(`${whose}のワークスペースを開きました。Orca で${whose}のチャットを探してください。`, `The workspace of ${whose} is open. Look for its chat in Orca.`)}</span>${button('guide-close', html`${glyph('close')}<span class="sr">${t('案内を閉じる', 'Close this hint')}</span>`)}</p>`
}

let announced = ''
let states = new Map<string, string>()

function render() {
  const stale = board && (failed || Date.now() - board.observedAt > STALE_MS)
  const workspace = board?.workspace
  const english = locale() === 'en'
  const switchLabel = english ? '日本語に切り替える' : 'Switch to English'
  paint(head, html`<div class="bar">
      <p class="mark">${svg(logo)}Pyramid Crew</p>
      <button type="button" class="tool" data-act="language" data-focus="language" lang="${english ? 'ja' : 'en'}" aria-label="${switchLabel}" title="${switchLabel}">${english ? '日本語' : 'EN'}</button>
      <button type="button" class="tool ${loading ? 'wait' : ''}" data-act="refresh" data-arg="" data-focus="refresh" aria-label="${t('更新', 'Refresh')}" title="${t('更新', 'Refresh')}">${glyph('rotate')}</button>
    </div>
    ${workspace ? html`<p class="place"><b title="${workspace.name}"><bdi>${workspace.name}</bdi></b><span title="${workspace.branch}">${glyph('fork')}<bdi>${workspace.branch}</bdi></span></p>` : ''}
    ${stale ? html`<div class="stale">${glyph('clock')}<p><b>${t('最新の状態ではありません', 'This is not the latest state')}</b>${t(`${clock(board!.observedAt)} 時点の内容です。その後の変化は反映されていません。`, `Shown as of ${clock(board!.observedAt)}. Later changes are missing.`)}</p>${button('refresh', t('更新', 'Refresh'), { arg: 'stale', style: 'quiet' })}</div>` : ''}`)
  paint(flash, html`${message && html`<p class="${message.tone}">${glyph(message.tone === 'warn' ? 'conflict' : 'check')}<span>${message.text}</span></p>`}${guide && guidance(guide)}`)
  paint(main, showStart && start && board ? startView(start, sections, (id) => titleOf(board!, id), board.workspace?.name ?? '', maybeOpen(board)) : content())
  main.setAttribute('aria-busy', String(!board && !failed))
  paint(foot, board?.workspace ? html`<span>${glyph('clock')}${t(`${clock(board.observedAt)} に確認`, `Checked at ${clock(board.observedAt)}`)}</span>` : '')
  markChanges()
}

/** A member whose state changed since the last board is highlighted once. */
function markChanges() {
  const now = new Map<string, string>()
  for (const item of Array.from(main.querySelectorAll<HTMLElement>('[data-member]'))) {
    const { member, state } = item.dataset
    now.set(member!, state!)
    const before = states.get(member!)
    if (before !== undefined && before !== state) item.classList.add('changed')
  }
  if (now.size) states = now
}

// ---- reading

async function refresh() {
  if (loading) { again = true; return }
  const turn = epoch
  loading = true
  render()
  let reply: Board | null = null
  try {
    reply = await request('crew.board', null, { signal: reading.signal })
  } catch {
    // The page says that reading failed. The reason could hold a path, so it is not shown.
  }
  if (turn !== epoch) return
  loading = false
  failed = reply === null
  if (reply) accept(reply)
  render()
  if (again) {
    again = false
    void refresh()
  }
}

function accept(next: Board) {
  if (board && board.workspace?.id !== next.workspace?.id) forget()
  board = next
  if (start?.launch === 'uncertain' && (live(next).length || (recheck && !again))) {
    leaveStart()
    if (!live(next).length) message = { tone: 'warn', text: t('頼んだチームはまだ見つかりません。このワークスペースに進行役のチャットがないか確かめてください。', 'The team you started has not appeared. Check this workspace for a coordinator chat.') }
  }
  if (dismiss && !next.runs.some((run) => run.launchId === dismiss!.id && run.dismissable)) dismiss = null
  const sentence = next.workspace && next.project.state === 'ready' ? nextSentence(next) : ''
  if (sentence && announced && sentence !== announced) el('announce').textContent = sentence
  announced = sentence
}

/** Drops everything that belongs to one workspace. */
function forget() {
  board = null
  failed = false
  leaveStart()
  dismiss = null
  message = null
  announced = ''
  states = new Map()
  sections.clear()
  el('announce').textContent = ''
}

function leaveStart() {
  proposalTurn++
  start = null
  showStart = false
  recheck = false
}

function switchWorkspace(id: string | null) {
  // Orca also sends this event when a terminal opens or closes.
  if (id === scope) return void refresh()
  scope = id
  epoch++
  if (guide && Date.now() > guide.until) guide = null
  if (guide) guide.until = 0
  reading.abort()
  reading = new AbortController()
  loading = false
  again = false
  forget()
  window.scrollTo(0, 0)
  void refresh()
}

// ---- starting a team

function openStart() {
  showStart = true
  if (!start) {
    start = { slots: 3, proposal: 'loading', agents: 'loading', agent: null, picked: false, model: null, launch: 'idle' }
    void loadProposal()
    void loadAgents()
  }
  enter()
}

/** A new screen starts at its top with the focus on its title. */
function enter() {
  render()
  window.scrollTo(0, 0)
  main.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
}

async function loadProposal() {
  const mine = start!
  const turn = ++proposalTurn
  mine.proposal = 'loading'
  mine.launch = 'idle'
  render()
  let reply: Start['proposal']
  try {
    reply = await request('crew.proposal', { slots: mine.slots }, { signal: reading.signal, timeoutMs: 60_000 })
  } catch {
    reply = 'failed'
  }
  if (turn !== proposalTurn || mine !== start) return
  mine.proposal = reply
  preselect(mine)
  render()
}

async function loadAgents() {
  const mine = start!
  mine.agents = 'loading'
  render()
  try {
    mine.agents = (await request('crew.agents', null, { signal: reading.signal })).agents
  } catch {
    mine.agents = 'failed'
  }
  if (mine !== start) return
  preselect(mine)
  render()
}

/** Prefers the agent that can use the recorded models, and never overrides the owner's choice. */
function preselect(mine: Start) {
  const { agents, proposal } = mine
  if (typeof agents === 'string' || typeof proposal === 'string') return
  if (mine.picked && agents.some((agent) => agent.id === mine.agent)) return
  const host = proposal.status === 'proposal' ? proposal.host : null
  const best = agents.find((agent) => agent.id === host) ?? agents.find((agent) => agent.isDefault) ?? agents[0]
  if (best?.id !== mine.agent) mine.model = null
  mine.agent = best?.id ?? null
  mine.picked = false
}

async function launch() {
  const mine = start
  if (!mine || (mine.launch !== 'idle' && !(typeof mine.launch === 'object' && mine.launch.code === 'agent-unavailable')) || typeof mine.proposal === 'string' || mine.proposal.status !== 'proposal' || mine.agent === null) return
  mine.launch = 'sending'
  render()
  const turn = epoch
  let outcome: CrewRequests['crew.launch']['output']['status'] = 'uncertain'
  try {
    // Never aborted: leaving the workspace must not cut a launch in half.
    const reply = await request('crew.launch', { proposalId: mine.proposal.id, slots: mine.slots, agent: mine.agent, model: mine.model }, { timeoutMs: 120_000 })
    outcome = reply.status
    if (reply.status === 'refused') mine.launch = reply
  } catch {
    // No answer does not mean that nothing started.
  }
  if (turn !== epoch || mine !== start) return
  if (outcome === 'launched') {
    leaveStart()
    message = { tone: 'info', text: t('チームを始めました。まず進行役が計画を読みます。', 'The team has started. The coordinator reads the plan first.') }
    enter()
    void refresh()
    return
  }
  if (outcome === 'uncertain') mine.launch = 'uncertain'
  if (!showStart) message = { tone: 'warn', text: outcome === 'uncertain'
    ? t('起動の返事が届きませんでした。チームが動いている可能性があります。', 'The start was not confirmed. A team may be running.')
    : typeof mine.launch === 'object' ? refusal(mine.launch.code).title : '' }
  render()
}

// ---- actions

async function show(key: string) {
  const member = board && findMember(board, key)
  if (!member) return
  guide = null
  const turn = epoch
  let shown: CrewRequests['crew.open']['output']['shown'] = null
  try {
    // Not aborted: opening another workspace is itself a switch.
    shown = (await request('crew.open', { key })).shown
  } catch {
    // Same advice either way.
  }
  if (shown === 'workspace' && epoch - turn < 2) guide = { name: member.seat === 'coordinator' ? null : who(member), chat: member.chat, until: epoch === turn ? Date.now() + 5000 : 0 }
  if (shown === null && turn === epoch) message = { tone: 'warn', text: t('開けませんでした。すでに閉じられている可能性があります。', 'It could not be opened. It may already be closed.') }
  render()
}

async function settle(id: string) {
  if (dismiss?.id !== id || dismiss.sending) return
  dismiss = { id, sending: true }
  render()
  const turn = epoch
  let dismissed: boolean | null = null
  try {
    dismissed = (await request('crew.dismiss', { launchId: id })).dismissed
  } catch {
    // Unknown. The next board tells.
  }
  if (turn !== epoch) return
  dismiss = null
  if (dismissed) leaveStart()
  message = dismissed === null
    ? { tone: 'warn', text: t('記録を消せたか確認できませんでした。最新の状態を確かめてください。', 'It is not known whether the entry was cleared. Check the latest state.') }
    : dismissed
      ? { tone: 'info', text: t('チームの記録を消しました。', 'The team is cleared.') }
      : { tone: 'info', text: t('チームが動いている可能性があるため、記録は残しました。最新の状態を表示します。', 'The team may still be running, so nothing was cleared. Showing the latest state.') }
  render()
  void refresh()
}

const actions: Record<string, (arg: string) => void> = {
  refresh(from) {
    if (from === 'launch' && start?.launch === 'uncertain') recheck = true
    void refresh()
  },
  language() {
    setLanguage(locale() === 'ja' ? 'en' : 'ja')
    document.documentElement.lang = locale()
    render()
    void orca.storage.set(LANGUAGE, locale()).catch(() => {}) // The switch still works for this view.
  },
  open: (key) => void show(key),
  'guide-close'() {
    guide = null
    render()
  },
  start: openStart,
  team() {
    showStart = false
    if (start?.launch !== 'sending' && start?.launch !== 'uncertain') leaveStart()
    enter()
  },
  proposal: () => void loadProposal(),
  agents() {
    if (typeof start!.launch === 'object') start!.launch = 'idle'
    void loadAgents()
  },
  launch: () => void launch(),
  'dismiss-ask'(id) {
    dismiss = { id, sending: false }
    render()
    main.querySelector<HTMLElement>('.confirm button')?.focus()
  },
  'dismiss-cancel'() {
    dismiss = null
    render()
  },
  dismiss: (id) => void settle(id),
}

document.addEventListener('click', (event) => {
  // "toggle" comes later. A redraw in between would close the section again.
  const details = (event.target as Element).closest('summary')?.parentElement as HTMLDetailsElement | undefined
  if (details?.dataset.section) sections.set(details.dataset.section, !details.open)
  const target = (event.target as Element).closest<HTMLElement>('[data-act]')
  if (!target || target.getAttribute('aria-disabled') === 'true') return
  message = null
  render()
  actions[target.dataset.act!](target.dataset.arg ?? '')
})

document.addEventListener('change', (event) => {
  const field = event.target as HTMLInputElement | HTMLSelectElement
  if (!start || !field.dataset.field) return
  if (field.dataset.field === 'slots') {
    start.slots = Number(field.value)
    void loadProposal()
  } else {
    if (field.dataset.field === 'agent') {
      start.agent = field.value
      start.picked = true
      start.model = null
    } else start.model = field.value || null
    render()
  }
})

// Sections can also open without a click, for example by a search in the page. "toggle" does not bubble.
document.addEventListener('toggle', (event) => {
  const { dataset, open } = event.target as HTMLDetailsElement
  if (dataset.section && (event.target as Node).isConnected) sections.set(dataset.section, open)
}, true)

// ---- life

document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh() })
setInterval(() => { if (!document.hidden) void refresh() }, POLL_MS)
orca.plugin.on<keyof CrewEvents>('crew.changed', () => { if (!document.hidden) void refresh() })

render()
try {
  if (await orca.storage.get(LANGUAGE) === 'en') setLanguage('en')
} catch {
  // Japanese is the default.
}
document.documentElement.lang = locale()
render()
void refresh()
// The first event brings the current workspace and counts as a switch, so a
// board that was asked for before it can never be shown for the wrong one.
orca.on('workspace.changed', ({ context }) => switchWorkspace(context && (context.workspaceId ?? `${context.displayName}\n${context.branch}`)))
