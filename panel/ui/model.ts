// Decisions about a board, without any page. main.ts and the views only draw.
import type { Board, Member, NextStep, Problem, Question, TaskRow, TaskState, TeamRun } from '../protocol.ts'
import { lifecycle, seatName, t } from './words.ts'

export type Screen = 'no-workspace' | 'remote' | 'missing' | 'unreadable' | 'no-plan' | 'board'

const tools: Problem[] = ['orca-cli-missing', 'python-missing', 'core-missing']
const planProblems: Problem[] = ['python-missing', 'core-missing', 'core-unsupported', 'core-unreadable', 'core-changed']
const orcaProblems: Problem[] = ['orca-cli-missing', 'orca-unreachable', 'orca-partial']

/** A readable half is always worth showing, so a full-page message needs an empty board. */
export function screen(board: Board): Screen {
  if (!board.workspace) return 'no-workspace'
  if (board.problems.includes('remote-workspace')) return 'remote'
  if (board.runs.length || board.project.state === 'ready') return 'board'
  if (board.problems.some((p) => tools.includes(p))) return 'missing'
  return board.project.state === 'none' ? 'no-plan' : 'unreadable'
}

export const planProblem = (board: Board): Problem =>
  board.problems.find((p) => planProblems.includes(p)) ?? 'core-unreadable'

export const teamUncertain = (board: Board) => board.problems.some((p) => orcaProblems.includes(p))

export const live = (board: Board) => board.runs.filter((run) => run.state !== 'settled')
export const settled = (board: Board) => board.runs.filter((run) => run.state === 'settled')
/**
 * A team from elsewhere ends when Orca stops listing its coordinator. An agent that sleeps in the
 * middle of a turn or got a new ID is not listed either, so only the owner can tell.
 */
export const maybeOpen = (board: Board) => settled(board).some((run) =>
  !run.launchId && run.coordinator?.state === 'lost' && run.members.some((member) => member.state === 'idle'))

/** A launch that never showed a team. Its Run is missing, so it goes by the launch ID. */
export const lost = (run: TeamRun) => run.dismissable && run.id === run.launchId && run.state !== 'stalled'

const held = (task: TaskRow) => task.claimed || task.state === 'working' || task.state === 'paused'

/** The worker still decides. This only avoids offering a start that it must refuse. */
export const canStart = (board: Board) =>
  board.project.state === 'ready' && board.project.lifecycle === 'active' && !live(board).length && !teamUncertain(board)
  && !board.project.tasks.some(held)

export const people = (run: TeamRun) => (run.coordinator ? [run.coordinator, ...run.members] : run.members)

export function findMember(board: Board, key: string | null): Member | null {
  if (key === null) return null
  for (const run of board.runs) for (const member of people(run)) if (member.key === key) return member
  return null
}

const attention: Member['state'][] = ['failed', 'lost', 'waiting', 'idle', 'unknown', 'working', 'starting', 'reported']
export const ordered = (members: Member[]) =>
  [...members].sort((a, b) => attention.indexOf(a.state) - attention.indexOf(b.state))

/** Questions go to the coordinator, so its chat is where an answer lands. */
export function answerKey(run: TeamRun, question: Question): string | null {
  if (run.coordinator?.opens) return run.coordinator.key
  const asker = run.members.find((m) => m.key === question.from)
  return asker?.opens ? asker.key : null
}

// What is stuck comes first, accepted work last.
const order: TaskState[] = ['blocked', 'needs-rework', 'awaiting-check', 'working', 'paused', 'ready', 'locked', 'verified']
export const groups = (tasks: TaskRow[]) =>
  order.map((state) => ({ state, tasks: tasks.filter((task) => task.state === state) })).filter((g) => g.tasks.length)

export const titleOf = (board: Board, id: string) => board.project.tasks.find((task) => task.id === id)?.title ?? null

/** Titles of the named tasks, or null when none of them is on the board. */
function subject(board: Board, nodes: string[]): string | null {
  const title = nodes.map((id) => titleOf(board, id)).find((found) => found !== null)
  if (title == null) return null
  const rest = nodes.length - 1
  const name = short(title, 60)
  return t(`「${name}」${rest ? `ほか${rest}件` : ''}`, `“${name}”${rest ? ` and ${rest} more` : ''}`)
}

const short = (text: string, limit: number) => (text.length > limit ? text.slice(0, limit - 1) + '…' : text)
export const who = ({ name, seat }: Member) => seat === 'coordinator' ? seatName(seat) : short(name, 40) || (seat ? seatName(seat) : t('メンバー', 'A member'))

const whoever = (member: Member) => member.seat === 'coordinator' ? t('進行役', 'The coordinator') : who(member)

/** Only the owner can find out what became of a lost launch. */
const allLost = (board: Board) => live(board).length > 0 && live(board).every(lost)

export type Turn = NextStep['owner'] | 'unclear' | 'ended'
/** Whose turn the card shows. Not knowing and a closed plan are both different from nothing to do. */
export function turn(board: Board): Turn {
  const { code, owner } = board.next
  if (allLost(board)) return 'you'
  if (owner !== 'none') return owner
  return code === 'unknown' ? 'unclear' : code === 'plan-ended' ? 'ended' : 'none'
}

/** Running the same check again without a repair only costs another try, so it is not offered first. */
const failedCheck = ({ next, project }: Board) => next.code === 'run-check'
  && project.tasks.some((row) => row.id === next.nodes[0] && row.gate && row.state === 'needs-rework')

export function nextSentence(board: Board): string {
  const running = live(board)
  if (allLost(board)) return t('前に頼んだチームが動いているか確かめてください。', 'Check whether the team you started is running.')
  const { code, owner, member: key, nodes } = board.next
  const asked = code === 'answer-question' ? firstQuestion(board) : undefined
  const member = findMember(board, asked ? asked.question.from : key)
  const name = member && who(member)
  const task = subject(board, nodes)
  const you = owner === 'you'
  const named = board.project.tasks.filter((row) => nodes.includes(row.id))
  const stuck = named.length > 0 && named.every((row) => row.state === 'blocked')
  const left = named.length > 0 && named.every((row) => row.state === 'paused' && !row.claimed)
  const sentences: Record<NextStep['code'], () => string> = {
    'answer-question': () => member && !asked
      ? t(`${whoever(member)}が返答を待っています。チャットを開いて答えてください。`, `${whoever(member)} is waiting for an answer. Open its chat and reply there.`)
      : you
      ? name ? t(`${name}の質問に答えてください。`, `Answer the question from ${name}.`) : t('届いている質問に答えてください。', 'Answer the open question.')
      : name ? t(`${name}の質問に、進行役が答える番です。`, `The coordinator needs to answer ${name}.`) : t('届いている質問に、進行役が答える番です。', 'The coordinator needs to answer an open question.'),
    'wait-for-team': () => task
      ? t(`チームが${task}を進めています。`, `The team is working on ${task}.`)
      : t('チームが作業を進めています。', 'The team is working.'),
    'review-report': () => you
      ? name ? t(`${name}の報告を確認してください。`, `Review the report from ${name}.`) : t('届いた報告を確認してください。', 'Review the new report.')
      : name ? t(`${name}の報告が届きました。進行役が内容を確かめます。`, `${name} reported. The coordinator checks it next.`) : t('報告が届きました。進行役が内容を確かめます。', 'A report arrived. The coordinator checks it next.'),
    reconcile: () => member
      ? you
        ? t(`${whoever(member)}が止まっています。チャットを読んで、どう進めるか決めてください。`, `${whoever(member)} has stopped. Read its chat and decide how to go on.`)
        : t(`${whoever(member)}が止まっています。進行役が対応する番です。`, `${whoever(member)} has stopped. The coordinator deals with it next.`)
      : running.length
      ? t('チームが止まっています。Orca でチームのチャットを読んで、どう進めるか決めてください。', 'The team has stopped. Read its chats in Orca and decide how to go on.')
      : left
      ? t(`${task}は一時停止中です。続けるか手放すかを決めてください。`, `${task} is paused. Decide whether to continue or release it.`)
      : stuck
      ? t(`${task}が止まっています。担当しているチャットで原因を確かめてください。`, `${task} is stuck. Look in the chat that has it for the reason.`)
      // An ordinary chat can hold a task too, and it may be busy right now.
      : t(`${task ?? '一部のタスク'}には担当がいます。作業中かもしれないので、Orca でチャットを確かめてください。`, `Someone already has ${task ?? 'a task'}. A chat may be working on it now, so check your chats in Orca.`),
    'run-check': () => failedCheck(board)
      ? t(`${task}は前回の検証に合格しませんでした。原因を直してから、もう一度検証してください。`, `${task} did not pass its last check. Fix the cause before it is checked again.`)
      : task
      ? t(`${task}を検証できます。`, `${task} is ready for its check.`)
      : t('次の検証を始められます。', 'The next check is ready.'),
    'start-team': () => task
      ? t(`${task}に着手できます。`, `${task} is ready to start.`)
      : t('次のタスクに着手できます。', 'The next task is ready to start.'),
    'resolve-blocker': () => task
      ? t(`${task}が止まっています。原因を取り除いてください。`, `${task} is stuck. Clear what blocks it.`)
      : name ? t(`${name}の作業が止まっています。チャットで原因を確認してください。`, `${name} is stuck. Check the chat for the reason.`) : t('止まっているタスクがあります。原因を取り除いてください。', 'A task is stuck. Clear what blocks it.'),
    'confirm-close': () => t('検証はすべて終わりました。計画を完了してよいか確認してください。', 'Every check is done. Confirm that the plan can be closed.'),
    complete: () => t('この計画は完了しました。', 'This plan is complete.'),
    'plan-ended': () => t('この計画は保管済みで、もう動いていません。', 'This plan is archived and no longer active.'),
    'no-plan': () => t('まだ計画がありません。Pyramid Task に計画づくりを頼んでください。', 'There is no plan yet. Ask Pyramid Task to make one.'),
    unknown: () => running.length
      ? t('次にすることを判断できません。進行役のチャットで確認してください。', 'The next step is unclear. Check the coordinator’s chat.')
      : t('次にすることを判断できません。少し待ってから更新してください。', 'The next step is unclear. Wait a moment, then refresh.'),
  }
  return sentences[code]()
}

export function nextOwner(board: Board): string {
  const member = findMember(board, board.next.member)
  const owner = turn(board)
  if (owner === 'you') return t('あなたの番です', 'Your turn')
  if (owner === 'coordinator') return t('進行役の番です', 'Coordinator’s turn')
  if (owner === 'member') return member ? t(`${who(member)}の番です`, `${who(member)}’s turn`) : t('メンバーの番です', 'A member’s turn')
  if (owner === 'unclear') return t('確認できません', 'Unclear')
  if (owner === 'ended') return lifecycle('archived')
  return t('対応は不要です', 'Nothing for you to do')
}

/** Undefined when the named member waits at a prompt in its own chat. Another member's question is not it. */
function firstQuestion(board: Board) {
  const all = live(board).flatMap((run) => run.questions.map((question) => ({ run, question })))
  const { member } = board.next
  return all.find((entry) => entry.question.from === member) ?? (member === null ? all[0] : undefined)
}

export type Action = { act: 'start' } | { act: 'refresh' } | { act: 'open'; key: string; answer: boolean } | null

export function nextAction(board: Board): Action {
  const { code, member: key } = board.next
  if (code === 'complete' || code === 'plan-ended' || code === 'no-plan') return null
  if (failedCheck(board)) return null
  if ((code === 'start-team' || code === 'run-check') && canStart(board)) return { act: 'start' }
  const asked = code === 'answer-question' ? firstQuestion(board) : undefined
  if (asked) {
    const target = answerKey(asked.run, asked.question)
    return target ? { act: 'open', key: target, answer: true } : null
  }
  const running = live(board)
  if (code === 'unknown' && !running.length) return { act: 'refresh' }
  const member = findMember(board, key)
  const target = member?.opens ? member : running.find((run) => run.coordinator?.opens && !lost(run))?.coordinator
  return target ? { act: 'open', key: target.key, answer: code === 'answer-question' } : null
}
