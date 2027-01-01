// Every word of the sidebar. Written for an owner who does not know how the
// plugin, Orca or Pyramid Task work inside. Codes never reach the page.
import type {
  Language, Member, Problem, Project, ProposalKind, RefusalCode, SeatName, Stage, TaskState, TeamRun, Warning,
} from '../protocol.ts'

let language: Language = 'ja'
export const locale = () => language
export const setLanguage = (next: Language) => { language = next }
export const t = (ja: string, en: string) => (language === 'en' ? en : ja)

type Pair = [ja: string, en: string]
const say = ([ja, en]: Pair) => t(ja, en)
/** What happened, then what to do about it. */
export interface Advice { title: string; body: string }
const advise = ([title, body]: [Pair, Pair]): Advice => ({ title: say(title), body: say(body) })

const stages: Record<Stage, Pair> = {
  plan: ['計画', 'Plan'],
  execute: ['実装', 'Build'],
  check: ['検証', 'Verify'],
  advise: ['助言', 'Advise'],
}
export const stageName = (stage: Stage) => say(stages[stage])

const seatNames: Record<SeatName, Pair> = {
  coordinator: ['進行役', 'Coordinator'],
  builder: ['実装担当', 'Builder'],
  architect: ['設計担当', 'Designer'],
  verifier: ['設計レビュー担当', 'Design reviewer'],
  reproducer: ['再現担当', 'Reproducer'],
  tracer: ['原因調査担当', 'Investigator'],
  behavior: ['動作検証担当', 'Behavior checker'],
  integration: ['結合検証担当', 'Integration checker'],
}
export const seatName = (seat: SeatName) => say(seatNames[seat])

const memberStates: Record<Member['state'], Pair> = {
  starting: ['起動中', 'Starting'],
  working: ['作業中', 'Working'],
  waiting: ['返答待ち', 'Waiting for an answer'],
  idle: ['報告なしで停止', 'Stopped without a report'],
  reported: ['報告済み・未検証', 'Reported, not yet checked'],
  failed: ['失敗', 'Failed'],
  lost: ['応答なし', 'Not responding'],
  unknown: ['状態不明', 'Status unknown'],
}
/** A coordinator rests between turns until Orca wakes it. A worker that does so has left its task open. */
export const memberState = ({ state, seat }: Pick<Member, 'state' | 'seat'>, stalled = false) =>
  state !== 'idle' || seat !== 'coordinator' ? say(memberStates[state])
    : stalled ? t('止まっています', 'Has stopped') : t('チームの報告待ち', 'Waiting for its team')

const runStates: Record<TeamRun['state'], Pair> = {
  starting: ['起動中', 'Starting'],
  active: ['進行中', 'In progress'],
  waiting: ['返答待ち', 'Waiting for an answer'],
  stalled: ['誰も作業していない', 'Nobody is working'],
  settled: ['終了', 'Ended'],
  unknown: ['状態不明', 'Status unknown'],
}
export const runState = (state: TeamRun['state']) => say(runStates[state])

const taskStates: Record<TaskState, Pair> = {
  blocked: ['止まっている・対応が必要', 'Blocked, needs action'],
  'needs-rework': ['手直しが必要', 'Needs rework'],
  'awaiting-check': ['実装済み・検証待ち', 'Built, waiting for its check'],
  working: ['作業中', 'In progress'],
  paused: ['一時停止中', 'Paused'],
  ready: ['着手できる', 'Ready to start'],
  locked: ['前のタスクの完了待ち', 'Waiting for earlier tasks'],
  verified: ['検証済み', 'Verified'],
}
export const taskState = (state: TaskState) => say(taskStates[state])

const lifecycles: Record<NonNullable<Project['lifecycle']>, Pair> = {
  active: ['進行中', 'Active'],
  completed: ['完了', 'Completed'],
  archived: ['保管済み', 'Archived'],
}
export const lifecycle = (value: NonNullable<Project['lifecycle']>) => say(lifecycles[value])

const problems: Record<Problem, [Pair, Pair]> = {
  'orca-cli-missing': [
    ['Orca のコマンドが見つかりません', 'The Orca command is missing'],
    ['チームの状況を確認できません。Orca の設定でコマンドラインツールをインストールしてから、更新してください。', 'The team cannot be checked. Install the command line tool from Orca’s settings, then refresh.']],
  'orca-unreachable': [
    ['チームの状況を取得できません', 'The team cannot be reached'],
    ['Orca から返事がありません。チームは動き続けている可能性があります。少し待ってから更新してください。', 'Orca did not answer. A team may still be running. Wait a moment, then refresh.']],
  'orca-partial': [
    ['チームの情報が一部欠けています', 'Some team details are missing'],
    ['表示されていないメンバーや質問があるかもしれません。更新しても直らないときは、進行役のチャットで確認してください。', 'Members or questions may be missing here. If refreshing does not help, check the coordinator’s chat.']],
  'python-missing': [
    ['Python が見つかりません', 'Python is missing'],
    ['計画を読むには Python 3.10 以降が必要です。インストールするか、Orca の設定にある Pyramid Crew の「Python」で場所を指定してください。', 'Reading the plan needs Python 3.10 or later. Install it, or set its location under Python in Orca’s settings for Pyramid Crew.']],
  'core-missing': [
    ['Pyramid Task が見つかりません', 'Pyramid Task is missing'],
    ['Pyramid Task をインストールするか、Orca の設定にある Pyramid Crew の「Pyramid Task folder」で場所を指定してください。', 'Install Pyramid Task, or set its location under Pyramid Task folder in Orca’s settings for Pyramid Crew.']],
  'core-unsupported': [
    ['この版の Pyramid Task には対応していません', 'This version of Pyramid Task is not supported'],
    ['Pyramid Task と Pyramid Crew を最新版に更新してから、もう一度開いてください。', 'Update Pyramid Task and Pyramid Crew, then open the sidebar again.']],
  'core-unreadable': [
    ['計画を読み取れません', 'The plan cannot be read'],
    ['計画のファイルが壊れているか、途中の状態かもしれません。エージェントのチャットで、Pyramid Task に計画の確認を頼んでください。', 'The plan may be damaged or half written. In an agent chat, ask Pyramid Task to check it.']],
  'core-changed': [
    ['読み取り中に計画が変わりました', 'The plan changed while it was being read'],
    ['更新すると、新しい内容が表示されます。', 'Refresh to see the new version.']],
  'models-unknown': [
    ['担当ごとのモデルを確認できません', 'The models for each stage are not confirmed'],
    ['チームを始めると、進行役がどのモデルを使うか質問します。', 'When you start a team, the coordinator will ask which models to use.']],
  'remote-workspace': [
    ['このワークスペースでは使えません', 'This workspace is not supported'],
    ['Pyramid Crew が読めるのは、このマシンにある Git 作業ツリーだけです。ローカルのワークスペースに切り替えてください。', 'Pyramid Crew only reads Git worktrees on this machine. Switch to a local workspace.']],
}
export const problem = (code: Problem) => advise(problems[code])

const refusals: Record<RefusalCode, [Pair, Pair]> = {
  'no-workspace': [
    ['ワークスペースが選ばれていません', 'No workspace is selected'],
    ['チームを始めたいワークスペースを Orca で開いてください。', 'Open the workspace you want to work in.']],
  'remote-workspace': problems['remote-workspace'],
  'no-plan': [
    ['まだ計画がありません', 'There is no plan yet'],
    ['先にエージェントのチャットで、Pyramid Task に計画づくりを頼んでください。', 'First ask Pyramid Task for a plan in an agent chat.']],
  'core-unreadable': problems['core-unreadable'],
  'intent-inactive': [
    ['この計画はもう動いていません', 'This plan is no longer active'],
    ['続きがある場合は、エージェントのチャットで Pyramid Task に新しい目標を立てるよう頼んでください。', 'To continue, ask Pyramid Task for a new goal in an agent chat.']],
  'nothing-ready': [
    ['いま着手できるタスクがありません', 'No task is ready to start'],
    ['検証待ちや止まっているタスクを先に片付けると、次のタスクに着手できます。チームの画面で確認してください。', 'Clear the tasks that are blocked or waiting for a check first. You can see them on the team screen.']],
  'work-in-progress': [
    ['すでに担当がいるか、一時停止中のタスクがあります', 'Some tasks are taken or paused'],
    ['別のチャットが作業中かもしれません。Orca でそのチャットを確かめ、終わるのを待つか、続けるか手放すかを決めてください。', 'Another chat may be working on them now. Find it in Orca, then wait for it, or decide whether to continue or release the work.']],
  'team-running': [
    ['動いているチームがあるかもしれません', 'A team may already be running'],
    ['すでにチームが動いているか、動いていないことを確認できませんでした。同じ作業が重ならないよう、新しいチームは始めていません。チームの画面で確認してください。', 'A team is running, or it was not possible to rule that out. Nothing new was started, so work is not done twice. Check the team screen.']],
  stale: [
    ['この案は古くなりました', 'This proposal is out of date'],
    ['表示したあとに計画が変わったため、チームは始めていません。新しい案を確認してください。', 'The plan changed after you opened it, so nothing was started. Review the new proposal.']],
  'agent-unavailable': [
    ['選んだエージェントを使えません', 'The chosen agent is not available'],
    ['チームは始めていません。別のエージェントを選ぶか、Orca の設定でそのエージェントを確認してください。', 'Nothing was started. Choose another agent, or check this one in Orca’s settings.']],
  invalid: [
    ['依頼の内容を確認できませんでした', 'The request could not be confirmed'],
    ['チームは始めていません。案を読み込み直してから、もう一度選んでください。', 'Nothing was started. Load the proposal again and choose once more.']],
}
export const refusal = (code: RefusalCode) => advise(refusals[code])

const warnings: Record<Warning, Pair> = {
  'models-unknown': [
    '段階ごとのモデルがまだ決まっていません。作業の前に、進行役がどれを使うか質問します。',
    'The model for each stage is not decided. The coordinator will ask you before the work starts.'],
  'serial-only': [
    '同時に進められるタスクがないため、1件ずつ進めます。',
    'No tasks can safely run at the same time, so they run one after another.'],
  'needs-isolation': [
    '変更がぶつからないよう、実装担当ごとに別の作業ツリーを使います。',
    'Each builder gets a separate worktree so changes do not collide.'],
  'fewer-seats-than-asked': [
    'いまの計画では、選んだ人数まで必要ありません。少ない人数で始めます。',
    'The plan does not need as many seats as you chose, so the team is smaller.'],
}
export const warning = (code: Warning) => say(warnings[code])

const kinds: Record<ProposalKind, Pair> = {
  build: ['実装を進めます', 'Build the next part'],
  verify: ['できあがったものを検証します', 'Check what was built'],
  investigate: ['食い違いの原因を調べます', 'Find out why results differ'],
  plan: ['作る前に進め方を固めます', 'Settle the approach before building'],
}
export const kindName = (kind: ProposalKind) => say(kinds[kind])

/** Whole units only. null stays unknown. */
export function elapsed(since: number | null, now: number): string | null {
  if (since === null) return null
  const minutes = Math.floor((now - since) / 60000)
  if (minutes < 1) return t('1分未満', 'under a minute')
  const hours = Math.floor(minutes / 60)
  if (hours < 1) return t(`${minutes}分`, `${minutes} min`)
  if (hours < 24) return t(`${hours}時間${minutes % 60 ? `${minutes % 60}分` : ''}`, `${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`)
  const days = Math.floor(hours / 24)
  return t(`${days}日`, days === 1 ? '1 day' : `${days} days`)
}

export const clock = (at: number) =>
  new Date(at).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

const agents: Record<string, string> = { claude: 'Claude', codex: 'Codex' }
export const agentName = (id: string) => agents[id] ?? id
