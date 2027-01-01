import type { AgentChoice, Proposal, Refusal, Seat } from '../protocol.ts'
import { portrait } from './art.ts'
import { button, glyph, html, section, svg, type Markup, type Sections } from './markup.ts'
import { notice } from './team.ts'
import { agentName, kindName, refusal, seatName, stageName, t, warning } from './words.ts'

export interface Start {
  slots: number
  /** failed: the request itself broke, so nothing is known. */
  proposal: Proposal | Refusal | 'loading' | 'failed'
  agents: AgentChoice[] | 'loading' | 'failed'
  agent: string | null
  /** The owner picked the agent, so it is no longer preselected. */
  picked: boolean
  model: string | null
  launch: 'idle' | 'sending' | 'uncertain' | Refusal
}

/** A refusal names tasks by ID. Titles come from the board; an ID alone is the last resort. */
export type TitleOf = (id: string) => string | null

function refused({ code, nodes }: Refusal, titleOf: TitleOf) {
  const { title, body } = refusal(code)
  const act = code === 'team-running' || code === 'nothing-ready' || code === 'work-in-progress'
    ? button('team', t('チームの画面を見る', 'Go to the team screen'), { style: 'quiet' })
    : code === 'agent-unavailable'
      ? button('agents', t('エージェントを読み込み直す', 'Reload agents'), { style: 'quiet' })
      : button('proposal', code === 'stale' || code === 'invalid' ? t('新しい案を見る', 'Load a new proposal') : t('もう一度確認する', 'Check again'), { style: 'quiet' })
  return notice('warn', title, body, html`
    ${nodes.length ? html`<ul class="names">${nodes.map((id) => html`<li><bdi>${titleOf(id) ?? html`<code>${id}</code>`}</bdi></li>`)}</ul>` : ''}
    <div class="actions">${act}</div>`)
}

function seats(list: Seat[], proposal: Proposal) {
  return html`<ul class="seats">${list.map((seat) => html`<li>
    ${svg(portrait(seat.seat))}
    <span><b>${seatName(seat.seat)}</b>${proposal.nodes.length > 1 && seat.nodeId ? html`<small><bdi>${proposal.nodes.find((n) => n.id === seat.nodeId)?.title}</bdi></small>` : ''}</span>
    <span class="route">${seat.stage ? html`<b class="stage stage-${seat.stage}">${stageName(seat.stage)}</b>` : ''}<small><bdi>${seat.model ?? (seat.seat === 'coordinator' ? t('下で選択', 'Chosen below') : t('モデル未定', 'Model undecided'))}</bdi></small></span>
  </li>`)}</ul>`
}

const earlierTeam = () => t(
  'このワークスペースの前のチームは、終わっていないかもしれません。進行役のチャットが Orca の一覧になく、報告を終えていないメンバーがいます。Orca でチャットを確かめてから始めてください。',
  'An earlier team in this workspace may not be over. Orca does not list its coordinator, and one of its members never reported. Look at its chats in Orca before you start.')

function plan(proposal: Proposal, sections: Sections, maybeOpen: boolean) {
  const now = proposal.seats.filter((seat) => seat.starts === 'now')
  const later = proposal.seats.filter((seat) => seat.starts === 'after-build')
  return html`<section class="block">
      <h2>${t('取り組むこと', 'What the team does')}</h2>
      <p class="title">${kindName(proposal.kind)}</p>
      <ul class="names">${proposal.nodes.map((node) => html`<li><bdi>${node.title}</bdi></li>`)}</ul>
    </section>
    ${maybeOpen || proposal.warnings.length ? html`<section class="block"><h2>${t('始める前に', 'Before you start')}</h2><ul class="warnings">${maybeOpen ? html`<li>${glyph('conflict')}<span>${earlierTeam()}</span></li>` : ''}${proposal.warnings.map((code) => html`<li>${glyph('info')}<span>${warning(code)}</span></li>`)}</ul></section>` : ''}
    <section class="block">
      <h2>${t('最初のメンバー', 'Who starts now')}<span class="count">${t(`${now.length}人`, String(now.length))}</span></h2>
      ${seats(now, proposal)}
    </section>
    ${later.length ? html`<section class="block later">
      <h2>${proposal.kind === 'build' ? t('実装のあとに加わるメンバー', 'Who joins after the build') : t('あとから加わるメンバー', 'Who joins later')}<span class="count">${t(`${later.length}人`, String(later.length))}</span></h2>
      <p class="mini">${t(`同時に動くのは、進行役を含めて最大${proposal.slots}人です。`, `At most ${proposal.slots} work at once, coordinator included.`)}</p>
      ${seats(later, proposal)}
    </section>` : ''}
    <section class="block">
      <h2>${t('まとめの検証', 'Joint check')}</h2>
      ${proposal.joinGate
        ? html`<p class="gate">${glyph('gate')}<span>${t('全員の成果を合わせて、次の判定を受けます。', 'The combined result goes through this check.')}<b><bdi>${proposal.joinGate.title}</bdi></b></span></p>`
        : html`<p class="copy">${t('この案には、全員の成果をまとめて確かめる検証がありません。', 'This proposal has no check of the combined result.')}</p>`}
    </section>
    <div class="block">${section(sections, 'prompt', false,
      html`<span class="label">${glyph('file')}${t('進行役に送る指示の全文', 'Exact instructions for the coordinator')}</span>`,
      html`<pre tabindex="0" role="region" aria-label="${t('進行役に送る指示の全文', 'Exact instructions for the coordinator')}"><bdi>${proposal.prompt}</bdi></pre>`)}</div>`
}

/** Claude Agent Teams is Claude Code too, so it can use models recorded for Claude. */
const hostOf = (agent: string | null) => agent === 'claude-agent-teams' ? 'claude' : agent

function coordinator(start: Start, { host }: Proposal) {
  if (start.agents === 'loading') return html`<p class="copy">${t('使えるエージェントを確認しています…', 'Looking for available agents…')}</p>`
  if (start.agents === 'failed' || !start.agents.length) return notice('warn',
    start.agents === 'failed' ? t('エージェントを確認できません', 'The agents could not be loaded') : t('使えるエージェントがありません', 'No agent is available'),
    start.agents === 'failed' ? t('少し待ってから、もう一度読み込んでください。', 'Wait a moment, then load them again.') : t('Orca の設定で Claude や Codex などを使えるようにしてください。', 'Enable an agent such as Claude or Codex in Orca’s settings.'),
    html`<div class="actions">${button('agents', t('読み込み直す', 'Reload'), { style: 'quiet' })}</div>`)
  const models = start.agents.find((agent) => agent.id === start.agent)?.models ?? []
  return html`<div class="fields">
    <label>${t('エージェント', 'Agent')}<select data-field="agent" data-focus="field:agent">${start.agents.map((agent) => html`<option value="${agent.id}" ${agent.id === start.agent ? svg('selected') : ''}>${agent.name}</option>`)}</select></label>
    ${models.length ? html`<label>${t('モデル（任意）', 'Model (optional)')}<select data-field="model" data-focus="field:model"><option value="">${t('エージェントの設定に従う', 'Use the agent’s own setting')}</option>${models.map((model) => html`<option value="${model.id}" ${model.id === start.model ? svg('selected') : ''}>${model.name}</option>`)}</select></label>` : ''}
  </div>
  ${host && hostOf(start.agent) !== host ? html`<p class="caution" role="note">${glyph('info')}<span>${t(`計画で決めたモデルは ${agentName(host)} 用のため、このエージェントでは使えません。どのモデルを使うか、始めたあとに進行役が質問します。`, `The models chosen for this plan belong to ${agentName(host)}, so this agent cannot use them. The coordinator will ask you which models to use.`)}</span></p>` : ''}`
}

const uncertain = () => notice('warn',
  t('チームが動いているかもしれません', 'A team may be running'),
  t('起動を頼みましたが、Orca からの返事が届きませんでした。同じチームを二重に始めないよう、先に最新の状態を確認してください。', 'The start was requested, but Orca’s answer never arrived. Check the latest state first, so the same team is not started twice.'),
  html`<div class="actions">${button('refresh', t('最新の状態を見る', 'Refresh'), { arg: 'launch', style: 'cta' })}</div>`)

/** The brief tells the coordinator that the owner approved this, so it stands right above the button. */
function consent({ kind }: Proposal, workspace: string) {
  const place = html`<b><bdi>${workspace}</bdi></b>`
  return html`<p class="consent">${kind === 'verify'
    ? t(html`始めると、チームが${place}で検証を行い、その作業と判定を計画に記録します。`, html`Starting lets the team run this check in ${place} and record the work and the verdict in the plan.`)
    : t(html`始めると、チームが${place}のファイルを変更し、計画を更新します。`, html`Starting lets the team change files in ${place} and update the plan.`)}
    ${t('ここがコピーではなく、元のプロジェクトであることも確認したものとします。', 'It also confirms that this is the original project folder and not a copy.')}
    ${t('プッシュ、マージ、モデルの変更、計画の完了は、先にあなたへ確認するよう指示しています。', 'The team is told to ask you before it pushes, merges, changes models or closes the plan.')}</p>`
}

export function startView(start: Start, sections: Sections, titleOf: TitleOf, workspace: string, maybeOpen = false): Markup {
  const { proposal, launch } = start
  const sending = launch === 'sending'
  // A refused proposal is spent, unless only the agent was the problem.
  const spent = typeof launch === 'object' && launch.code !== 'agent-unavailable'
  const ready = typeof proposal === 'object' && proposal.status === 'proposal' && start.agent !== null && !sending
  const head = html`${button('team', html`${glyph('back')}${t('チームに戻る', 'Back to team')}`, { style: 'back' })}
    <h1 tabindex="-1">${t('チームを始める', 'Start a team')}</h1>`
  if (launch === 'uncertain') return html`${head}${uncertain()}`
  return html`${head}
    <fieldset class="slots" ${sending ? svg('disabled') : ''}>
      <legend>${t('同時に動く人数（進行役を含む）', 'Seats at once, coordinator included')}</legend>
      <div>${[2, 3, 4].map((n) => html`<label><input type="radio" name="slots" value="${n}" data-field="slots" data-focus="slots:${n}" ${n === start.slots ? svg('checked') : ''}><span>${t(`${n}人`, String(n))}</span></label>`)}</div>
    </fieldset>
    ${proposal === 'loading' ? html`<p class="copy wait">${glyph('rotate')}${t('計画からチームの案を作っています…', 'Working out a team from the plan…')}</p>`
      : proposal === 'failed' ? notice('warn', t('チームの案を作れませんでした', 'The proposal could not be loaded'), t('チームは始めていません。もう一度試してください。', 'Nothing was started. Please try again.'), html`<div class="actions">${button('proposal', t('もう一度試す', 'Try again'), { style: 'quiet' })}</div>`)
      : proposal.status === 'refused' ? refused(proposal, titleOf)
      : html`${plan(proposal, sections, maybeOpen)}
        <section class="block">
          <h2>${t('進行役', 'Coordinator')}</h2>
          ${coordinator(start, proposal)}
        </section>
        <section class="launch">
          ${typeof launch === 'object' ? refused(launch, titleOf) : ''}
          ${spent ? '' : html`${consent(proposal, workspace)}<p class="mini">${t('進行役のチャットが1つ開きます。ほかのメンバーは、進行役が必要に応じて呼びます。', 'One coordinator chat opens. It brings in the other members when they are needed.')}</p>
          ${button('launch', sending ? html`${glyph('rotate')}${t('起動しています…', 'Starting…')}` : t('この内容でチームを始める', 'Start this team'), { style: 'cta', off: !ready })}`}
        </section>`}`
}
