import type { Board, Member, Problem, TaskRow, TaskState, TeamRun } from '../protocol.ts'
import { portrait } from './art.ts'
import { button, glyph, html, long, section, svg, type Markup, type Sections } from './markup.ts'
import {
  answerKey, canStart, findMember, groups, live, lost, maybeOpen, nextAction, nextOwner, nextSentence, ordered, people,
  planProblem, settled, teamUncertain, titleOf, turn, who, type Turn,
} from './model.ts'
import { agentName, elapsed, lifecycle, memberState, problem, runState, seatName, stageName, t, taskState, clock } from './words.ts'

export interface TeamView {
  sections: Sections
  now: number
  /** The launch the owner is about to settle, and whether that request is on its way. */
  dismiss: { id: string; sending: boolean } | null
}

// Shape and words carry the state. Colour only repeats it.
const memberIcons: Record<Member['state'], string> = {
  starting: 'hollow', working: 'work', waiting: 'question', idle: 'pause', reported: 'file', failed: 'conflict', lost: 'conflict', unknown: 'unknown',
}
const runIcons: Record<TeamRun['state'], string> = {
  starting: 'hollow', active: 'work', waiting: 'question', stalled: 'pause', settled: 'flag', unknown: 'unknown',
}
const taskIcons: Record<TaskState, string> = {
  blocked: 'conflict', 'needs-rework': 'rotate', 'awaiting-check': 'awaiting', working: 'work', paused: 'pause', ready: 'arrow', locked: 'lock', verified: 'verified',
}

const turnIcons: Record<Turn, string> = { you: 'person', coordinator: 'chat', member: 'chat', none: 'check', unclear: 'unknown', ended: 'box' }

const chip = (kind: string, state: string, icon: string, label: string) =>
  html`<span class="chip ${kind}-${state}">${glyph(icon)}${label}</span>`

const startLabel = () => t('チームの案を見る', 'See the proposed team')
/** Orca cannot bring up one chat, so the button names what will really appear. */
function openLabel(member: Member, answer = false) {
  const name = member.seat === 'coordinator' ? t('進行役', 'the coordinator') : who(member)
  if (member.opens === 'terminal') return answer ? t(`${name}のターミナルで答える`, `Answer in ${name}’s terminal`) : t(`${name}のターミナルを開く`, `Open ${name}’s terminal`)
  return answer ? t(`${name}のワークスペースを開いて答える`, `Open ${name}’s workspace to answer`) : t(`${name}のワークスペースを開く`, `Open ${name}’s workspace`)
}

function next(board: Board): Markup {
  const action = nextAction(board)
  const owner = turn(board)
  return html`<section class="focus owner-${owner} ${board.next.code === 'resolve-blocker' ? 'stuck' : ''}" aria-labelledby="next-step">
    <p class="eyebrow">${t('次にすること', 'Next step')}<span class="turn">${glyph(turnIcons[owner])}${nextOwner(board)}</span></p>
    <h1 id="next-step" tabindex="-1">${nextSentence(board)}</h1>
    ${action?.act === 'start' ? button('start', html`${startLabel()}${glyph('next')}`, { style: 'cta' }) : ''}
    ${action?.act === 'refresh' ? button('refresh', html`${glyph('rotate')}${t('更新する', 'Refresh')}`, { arg: 'next', style: 'quiet' }) : ''}
    ${action?.act === 'open' ? button('open', html`${glyph('show')}<span>${openLabel(findMember(board, action.key)!, action.answer)}</span>`, { arg: action.key, style: owner === 'you' ? 'cta' : 'quiet' }) : ''}
  </section>`
}

function questions(board: Board, view: TeamView) {
  const open = live(board).flatMap((run) => run.questions.map((question) => ({ run, question })))
  if (!open.length) return ''
  return html`<section class="block asks">
    <h2>${t('未回答の質問', 'Unanswered questions')}<span class="count">${open.length}</span></h2>
    <ul>${open.map(({ run, question }) => {
      const asker = findMember(board, question.from)
      const waited = elapsed(question.askedAt, view.now)
      const target = answerKey(run, question)
      return html`<li class="ask">
        <p class="mini">${asker ? html`<b><bdi>${who(asker)}</bdi></b>` : t('質問した人は不明', 'Asked by an unknown member')}<span>${waited ? t(`${waited}前`, `${waited} ago`) : t('時刻不明', 'Time unknown')}</span></p>
        ${long(view.sections, 'question:' + question.id, question.text, 160)}
        ${target ? button('open', html`${glyph('show')}<span>${openLabel(findMember(board, target)!, true)}</span>`, { arg: target, style: 'quiet' }) : ''}
      </li>`
    })}</ul>
  </section>`
}

function person(board: Board, member: Member, view: TeamView, stalled = false) {
  const title = member.task ?? (member.nodeId && titleOf(board, member.nodeId))
  const time = elapsed(member.since, view.now)
  const resting = member.state === 'idle' && member.seat === 'coordinator' && !stalled
  const model = member.model ?? t('モデル不明', 'Model unknown')
  const body = html`${svg(portrait(member.seat))}
    <span class="who"><b><bdi>${who(member)}</bdi></b>${member.seat && who(member) !== seatName(member.seat) ? html`<small>${seatName(member.seat)}</small>` : ''}</span>
    ${member.opens ? html`<span class="go">${glyph('show')}</span>` : ''}
    <span class="what"><bdi>${title ?? (member.seat === 'coordinator' ? t('チーム全体の進行', 'Runs the team') : t('担当タスク不明', 'Task unknown'))}</bdi></span>
    <span class="how">${resting ? chip('member', 'resting', 'clock', memberState(member)) : chip('member', member.state, memberIcons[member.state], memberState(member, stalled))}${time || member.seat !== 'coordinator' ? html`<small>${time ?? t('経過時間不明', 'Time unknown')}</small>` : ''}<small><bdi>${member.agent ? `${agentName(member.agent)} · ` : ''}${model}</bdi></small></span>
    ${member.opens ? html`<span class="sr">${openLabel(member)}</span>` : ''}`
  return html`<li data-member="${member.key}" data-state="${member.state}">${member.opens
    ? button('open', body, { arg: member.key, style: 'member' })
    : html`<div class="member">${body}</div>`}</li>`
}

/** Only the owner can tell that a team is over, so this asks twice. */
function settle(id: string, view: TeamView, ask: string, sure: string, yes: string) {
  if (view.dismiss?.id !== id) return button('dismiss-ask', ask, { arg: id, style: 'link' })
  const { sending } = view.dismiss
  return html`<div class="confirm" role="group" aria-labelledby="confirm-text">
    <p id="confirm-text">${sure}</p>
    <div class="actions">
      ${button('dismiss', sending ? t('送信中…', 'Sending…') : yes, { arg: id, style: 'cta', off: sending })}
      ${button('dismiss-cancel', t('やめる', 'Cancel'), { off: sending })}
    </div>
  </div>`
}

function lostLaunch(run: TeamRun, view: TeamView) {
  return html`<div class="notice warn">
    ${glyph('unknown')}<div>
      <p class="head">${t('チームが動いているかもしれません', 'A team may be running')}</p>
      <p>${t('起動を頼みましたが、Orca からの返事が届きませんでした。ワークスペースを開いて、進行役のチャットがあるか確かめてください。', 'A start was requested, but Orca’s answer never arrived. Open the workspace and look for a coordinator chat.')}</p>
      <div class="actions">
        ${run.coordinator?.opens ? button('open', t('ワークスペースを開く', 'Open workspace'), { arg: run.coordinator.key, style: 'quiet' }) : ''}
        ${button('refresh', t('最新の状態を見る', 'Refresh'), { arg: 'launch', style: 'quiet' })}
      </div>
      ${settle(run.launchId!, view, t('確認したが、チームは動いていない', 'I checked, no team is running'),
        t('本当に動いていませんか。動いているチームがあると、同じ作業が二重に進みます。', 'Are you sure none is running? If one is, the same work would be done twice.'),
        t('動いていないので、記録を消す', 'None is running, clear this entry'))}
    </div>
  </div>`
}

/** A way out of a team that nobody works in. */
function ending(run: TeamRun, view: TeamView) {
  if (run.dismissable) return html`<div class="pad">${settle(run.launchId!, view, t('このチームは終わりにする', 'This team is over'),
    t('終わりにしても、開いているチャットは止まりません。あとでそのチャットを続けると、同じ作業が二重に進むことがあります。', 'Clearing the team does not stop its chats. If one of them goes on later, the same work could be done twice.'),
    t('チームの記録を消す', 'Clear this team'))}</div>`
  // Unknown can be a reading that failed once, so it never asks to close anything.
  if (run.state === 'unknown' && run.link === 'workers') return html`<p class="mini pad">${t('このチームが動いているか確認できません。更新しても変わらなければ、Orca でチームのチャットを確かめてください。', 'It is not known whether this team is working. If a refresh does not help, look at its chats in Orca.')}</p>`
  return run.state === 'stalled'
    ? html`<p class="mini pad">${t('ここから始めたチームではありません。終わりにするには、Orca で進行役のチャットを閉じてください。', 'This team was not started here. To end it, close its coordinator’s chat in Orca.')}</p>`
    : ''
}

function company(run: TeamRun) {
  if (run.members.length) return ''
  // It ended its turn before it opened a Run. Usually it has something to say.
  if (run.state === 'stalled' && run.id === run.launchId) return html`<p class="mini pad">${t('進行役はメンバーを呼ぶ前に止まりました。理由か質問がチャットに書かれているはずです。', 'The coordinator stopped before it brought anyone in. Its chat should say why, or ask you something.')}</p>`
  return run.state === 'stalled' ? '' : html`<p class="mini pad">${t('ほかのメンバーはまだいません。必要になると進行役が呼びます。', 'No other members yet. The coordinator brings them in when needed.')}</p>`
}

function team(board: Board, run: TeamRun, view: TeamView) {
  const stalled = run.state === 'stalled'
  if (lost(run)) return html`<section class="block"><h2>${t('チーム', 'Team')}</h2>${lostLaunch(run, view)}</section>`
  return html`<section class="block">
    <h2>${t('チーム', 'Team')}${chip('run', run.state, runIcons[run.state], runState(run.state))}</h2>
    ${run.objective && long(view.sections, 'objective:' + run.id, run.objective, 90)}
    <ul class="people">
      ${run.coordinator ? person(board, run.coordinator, view, stalled) : html`<li class="absent">${t('進行役を確認できません。', 'The coordinator cannot be identified.')}</li>`}
      ${ordered(run.members).map((member) => person(board, member, view))}
    </ul>
    ${company(run)}
    ${ending(run, view)}
  </section>`
}

function noTeam(board: Board) {
  const offered = nextAction(board)?.act === 'start'
  return html`<section class="block">
    <h2>${t('チーム', 'Team')}</h2>
    <p class="copy">${teamUncertain(board) || maybeOpen(board)
      ? t('チームが動いているかどうかを確認できません。', 'It is not known whether a team is running.')
      : t('このワークスペースで動いているチームはありません。', 'No team is running in this workspace.')}</p>
    ${!offered && canStart(board) ? button('start', html`${startLabel()}${glyph('next')}`, { style: 'quiet' }) : ''}
  </section>`
}

const meter = (label: string, done: number, total: number, level: string) =>
  html`<div class="meter ${level}"><span>${label}</span><b>${done}<small> / ${total}</small></b><progress max="${Math.max(total, 1)}" value="${done}" aria-label="${label}"></progress></div>`

const groupNote = (state: TaskState) => state === 'locked'
  ? html`<p class="mini pad">${t('前のタスクが終わると着手できます。いま対応することはありません。', 'These can start once earlier tasks are done. Nothing to do now.')}</p>`
  : state === 'awaiting-check'
  ? html`<p class="mini pad">${t('実装は終わっていますが、まだ検証に合格していません。', 'The work is built but has not passed its check yet.')}</p>`
  : ''

const row = (task: TaskRow) => html`<li class="task task-${task.state}">
  ${glyph(taskIcons[task.state])}
  <span><bdi>${task.title}</bdi>${task.claimed && task.state !== 'working' && task.state !== 'verified' ? html`<small>${t('担当が決まっています', 'Already taken')}</small>` : ''}</span>
  <small>${task.gate ? html`${glyph('gate')}${t('受け入れ判定', 'Acceptance')}` : task.stage ? stageName(task.stage) : ''}</small>
</li>`

function plan(board: Board, view: TeamView) {
  const { project } = board
  if (project.state === 'none') return html`<section class="block"><h2>${t('計画', 'Plan')}</h2><p class="copy">${t('このワークスペースにはまだ計画がありません。', 'This workspace has no plan yet.')}</p></section>`
  if (project.state === 'unreadable') {
    const { title, body } = problem(planProblem(board))
    return html`<section class="block"><h2>${t('計画', 'Plan')}</h2>${notice('warn', title, body)}</section>`
  }
  const { progress } = project
  return html`<section class="block">
    <h2>${t('計画', 'Plan')}${project.lifecycle && project.lifecycle !== 'active' ? html`<span class="chip">${glyph(project.lifecycle === 'archived' ? 'box' : 'flag')}${lifecycle(project.lifecycle)}</span>` : ''}</h2>
    <p class="title"><bdi>${project.title ?? t('名前のない計画', 'Untitled plan')}</bdi></p>
    ${project.goal && project.goal !== project.title ? long(view.sections, 'goal', project.goal, 120) : ''}
    ${progress
      ? html`<div class="meters">${meter(t('実装済み', 'Built'), progress.implemented, progress.executable, 'built')}${meter(t('検証済み', 'Verified'), progress.verified, progress.primary, 'verified')}</div>`
      : html`<p class="mini pad">${t('進み具合を確認できません。', 'Progress is unknown.')}</p>`}
    ${groups(project.tasks).map(({ state, tasks }) => section(view.sections, 'tasks:' + state, state === 'ready' ? tasks.length < 6 : state !== 'verified' && state !== 'locked',
      html`<span class="label task-${state}">${glyph(taskIcons[state])}${taskState(state)}</span><span class="count">${tasks.length}</span>`,
      html`${groupNote(state)}<ul>${tasks.map(row)}</ul>`))}
    ${project.tasksOmitted ? html`<p class="mini pad">${t(`ほかに${project.tasksOmitted}件のタスクがあります。`, `${project.tasksOmitted} more tasks are not listed.`)}</p>` : ''}
  </section>`
}

function earlier(board: Board, view: TeamView) {
  const runs = settled(board)
  if (!runs.length) return ''
  return html`<div class="block">${section(view.sections, 'earlier', false,
    html`<span class="label">${glyph('clock')}${t('これまでのチーム', 'Earlier teams')}</span><span class="count">${runs.length}</span>`,
    html`<ul>${runs.map((run) => html`<li class="past">
      ${long(view.sections, 'objective:' + run.id, run.objective || t('目的の記録なし', 'No stated goal'), 90)}
      <p class="mini"><span>${run.createdAt === null ? t('開始日不明', 'Start date unknown') : t(`${day(run.createdAt)} ${clock(run.createdAt)} 開始`, `Started ${day(run.createdAt)}, ${clock(run.createdAt)}`)}</span><span>${t(`${people(run).length}人`, people(run).length === 1 ? '1 seat' : `${people(run).length} seats`)}</span></p>
    </li>`)}</ul>`)}</div>`
}
const day = (at: number) => new Date(at).toLocaleDateString(t('ja', 'en'), { month: 'short', day: 'numeric' })

export const notice = (tone: 'warn' | 'info', title: string, body: string, actions: unknown = '') =>
  html`<div class="notice ${tone}">${glyph(tone === 'warn' ? 'conflict' : 'info')}<div><p class="head">${title}</p><p>${body}</p>${actions}</div></div>`

/** Problems of an otherwise readable board. An unreadable plan explains itself in its own section. */
function problems(board: Board) {
  const shown = board.project.state === 'unreadable' ? planProblem(board) : null
  return board.problems.filter((code: Problem) => code !== shown).map((code) => {
    const { title, body } = problem(code)
    return notice(code === 'models-unknown' || code === 'core-changed' ? 'info' : 'warn', title, body)
  })
}

export function teamView(board: Board, view: TeamView): Markup {
  const running = live(board)
  return html`${next(board)}
    ${problems(board)}
    ${questions(board, view)}
    ${running.length ? running.map((run) => team(board, run, view)) : noTeam(board)}
    ${/* null means Orca was not readable, which its own notice explains. */ board.unlinkedRuns ? html`<p class="mini pad">${t(`どのワークスペースのものか分からないチームが、ほかに${board.unlinkedRuns}件あります。`, `${board.unlinkedRuns} more ${board.unlinkedRuns === 1 ? 'team' : 'teams'} could not be matched to a workspace.`)}</p>` : ''}
    ${plan(board, view)}
    ${earlier(board, view)}`
}
