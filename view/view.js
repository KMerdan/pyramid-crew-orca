import { observe } from './snapshot.js'

const board = document.querySelector('main')
const status = document.querySelector('#status')
const language = document.querySelector('#language')
const refresh = document.querySelector('#refresh')
const t = (ja, en) => document.documentElement.lang === 'ja' ? ja : en
const unknown = () => t('不明', 'Unknown')

function el(tag, value, style) {
  const element = document.createElement(tag)
  if (value != null) element.textContent = value
  if (style) element.className = style
  return element
}

function block(tag, style, ...items) {
  const element = el(tag, null, style)
  element.append(...items)
  return element
}

const label = (value, tone = '') => el('span', value, 'label ' + tone)
const note = value => el('p', value, 'note')
const heading = (title, source) => block('div', 'heading', el('h2', title), el('small', source))
const actor = name => name === 'You' ? t('あなた', 'You') : name
const timestamp = value => value.replace('T', ' ').replace('Z', ' UTC')

function badge(lead) {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  icon.setAttribute('viewBox', '0 0 24 24')
  icon.setAttribute('aria-hidden', 'true')
  const mark = document.createElementNS(icon.namespaceURI, 'path')
  mark.setAttribute('d', lead
    ? 'M9 3h6v5H9z M12 8v5 M5 16v-3h14v3 M2 16h6v5H2z M16 16h6v5h-6z'
    : 'M5 20v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2H5z M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0z')
  icon.append(mark)
  return icon
}

function people(summary, next) {
  const states = {
    working: t('作業中', 'Working'), waiting: t('返答待ち', 'Waiting'),
    reported: t('報告済み', 'Reported'), offline: t('オフライン', 'Offline'), unknown: unknown(),
  }
  const roster = block('aside', 'roster', heading(t('参加者', 'Participants'), t('進行役の記録', 'Coordinator')))
  function person(name, role, state) {
    const active = next?.to === name
    const item = block('div', 'person' + (active ? ' active' : ''),
      badge(name === 'Orchestrator'), el('strong', name), note(role), label(state))
    if (active) item.append(label(t('次の担当', 'Up next'), 'accent'))
    return item
  }
  const lead = person('Orchestrator', t('進行役', 'Coordinator'), summary?.chat ?? unknown())
  roster.append(lead)
  if (!summary) roster.append(note(t('メンバーは未確認です。', 'Other participants unknown.')))
  for (const member of summary?.members ?? []) {
    const item = person(member.name, member.role, states[member.state])
    item.append(note(member.node), note('Task · ' + (member.task ?? unknown())),
      note('Dispatch · ' + (member.dispatch ?? unknown())))
    roster.append(item)
  }
  roster.append(note(t('報告や接続状況は、検証結果と別に表示します。',
    'Reports and connection status are separate from verification.')))
  return roster
}

function tasks(view) {
  const execution = {
    planned: t('未着手', 'Planned'), working: t('作業中', 'Working'), paused: t('一時停止', 'Paused'),
    implemented: t('実装済み', 'Implemented'), 'needs-rework': t('修正が必要', 'Needs rework'),
  }
  const verification = {
    unverified: t('未検証', 'Unverified'), pending: t('検証待ち', 'Awaiting verification'),
    failed: t('検証不合格', 'Verification failed'), passed: t('検証合格', 'Verified'),
  }
  const lifecycle = {
    active: t('進行中', 'Active'), completed: t('完了', 'Completed'), archived: t('アーカイブ済み', 'Archived'),
  }
  const card = block('section', 'tasks', heading(t('タスクの進捗', 'Task board'), 'Core'))
  for (const row of view.tasks) {
    const item = block('div', 'task', el('code', row.id))
    if (row.gate) item.append(label(t('合同検証', 'Joint gate'), 'accent'))
    item.append(label(execution[row.execution]), label(verification[row.verification],
      row.verification === 'passed' ? 'good' : row.verification === 'failed' ? 'warn' : ''))
    if (row.proof_gap) item.append(label(t('証拠不足', 'Evidence gap'), 'warn'))
    card.append(item)
  }
  card.append(note([view.intent, lifecycle[view.lifecycle], view.closure_ready
    ? t('終了条件を満たしています', 'Closure criteria met')
    : t('終了条件は未達です', 'Closure criteria unmet')].join(' · ')))
  return card
}

function cards(view, next) {
  const row = view.summary
  const source = t('進行役の記録', 'Coordinator')
  const brief = block('section', 'brief', heading(t('目標と受け入れ条件', 'Brief'), source),
    el('strong', row?.goal ?? unknown()))
  const list = el('ul')
  for (const criterion of row?.criteria ?? []) list.append(el('li', criterion))
  brief.append(list.childElementCount ? list : note(t('受け入れ条件は不明です。', 'Acceptance criteria unknown.')))

  const approval = block('section', 'approval', heading(t('計画の承認', 'Plan approval'), source))
  const decision = row?.approval
  if (decision) {
    const titles = { approved: t('承認済み', 'Approved'), pending: t('判断待ち', 'Pending'), declined: t('却下', 'Declined') }
    approval.append(label(titles[decision.status], decision.status === 'approved' ? 'good' : 'warn'),
      el('p', decision.decision), note(t('出典 · ', 'Source · ') + decision.source))
  } else approval.append(note(unknown()))

  const team = block('section', 'team', heading(t('チームの引き継ぎ', 'Team board'), source))
  if (row?.question) team.append(label(t('返答待ち', 'Awaiting reply'), 'warn'), el('p', row.question))
  team.append(note(t('結論 · ', 'Conclusion · ') + (row?.conclusion ?? unknown())))
  if (next) {
    team.append(block('div', 'route', el('strong', actor(next.from)),
      el('span', '⟶'), el('strong', actor(next.to))), el('p', next.action))
  } else team.append(note(t('次の担当は未確認です。', 'Next owner unconfirmed.')))

  const files = block('section', 'files', heading(t('ファイルの担当範囲', 'File claims'), 'Core + ' + source))
  for (const task of view.tasks) {
    const scopes = row?.scope.filter(item => item.node === task.id).map(item => item.label)
    files.append(block('div', 'file', el('code', task.id), label(task.claimed
      ? t('Core に担当登録あり', 'Core owner recorded') : t('Core に担当登録なし', 'No Core owner')),
      el('span', t('作業範囲 · ', 'Working scope · ') + (scopes?.join(' · ') || unknown()))))
  }
  files.append(note(t('担当範囲の表示は、ファイルをロックしません。', 'Work assignments do not lock files.')))
  return block('div', 'cards', brief, tasks(view), approval, team, files)
}

function draw(state, view) {
  board.replaceChildren()
  status.className = ''
  if (!view) {
    const messages = {
      loading: t('作業ツリーを確認中…', 'Checking the focused worktree…'),
      workspace: t('作業ツリーが一致しません。元の作業ツリーで開き直してください。',
        'Workspace unconfirmed. Reopen the snapshot in its original worktree.'),
      denied: t('読み取り権限がありません。元のチャットで作業を続けられます。',
        'Workspace access denied. Continue in the original chat.'),
      offline: t('オフラインです。再接続後に再読込してください。',
        'Offline. Reload after reconnecting.'),
      invalid: t('要約を確認できません。進行役に最新の記録を依頼してください。',
        'Invalid snapshot. Ask the coordinator for a current copy.'),
    }
    status.textContent = messages[state]
    return
  }
  const row = view.summary
  const stale = state === 'stale'
  const next = !stale && row?.handoff
  status.className = stale ? 'stale' : ''
  status.textContent = [
    stale ? t('古い記録です。次の担当は再確認が必要です。', 'Stale snapshot. Reconfirm the next owner.')
      : t('読み取り専用', 'Read only'),
    'Core · ' + timestamp(view.as_of),
    t('進行役 · ', 'Coordinator · ') + (row ? timestamp(row.as_of) : unknown()),
  ].join('   /   ')
  const intro = block('div', 'intro', block('div', 'context',
    el('code', view.intent), el('span', 'Run · ' + (row?.run ?? unknown())),
    el('span', t('候補 · ', 'Candidate · ') + view.candidate.slice(0, 12))),
    el('strong', next ? actor(next.to) + ' · ' + next.action : t('次の担当は未確認です。', 'Next owner unconfirmed.')))
  const back = block('details', 'back', el('summary', t('元のチャットで続ける', 'Continue in the original chat')),
    el('p', row?.chat ? t('Orca で以下のチャットを選び、Run を確認してから回答してください。',
      'Select this chat in Orca and confirm the Run before replying.') : t('元のチャットを進行役に確認してください。',
      'Ask the coordinator to confirm the original chat.')),
    el('strong', row?.chat ?? unknown()))
  if (row?.chat) {
    const reference = el('textarea', null, 'reference')
    reference.readOnly = true
    reference.rows = 4
    reference.setAttribute('aria-label', t('引き継ぎ用のメモ', 'Handoff reference'))
    reference.value = [row.chat, row.run, view.intent, view.candidate, row.question,
      next ? actor(next.to) + ' · ' + next.action : null].filter(Boolean).join(' · ')
    reference.onfocus = () => reference.select()
    back.append(reference)
  }
  intro.append(back)
  board.append(intro, block('div', 'flow', people(row, next), cards(view, next)),
    note(t('作業ツリー · ', 'Worktree · ') + view.location + '   /   ' +
      t('計画の版 · ', 'Plan revision · ') + view.plan_revision + '   /   ' +
      t('グラフの版 · ', 'Graph version · ') + view.graph_version))
}

if (window.orca?.document) {
  const reload = observe(window.orca, draw)
  refresh.onclick = reload
  language.onclick = () => {
    document.documentElement.lang = t('en', 'ja')
    language.textContent = t('English', '日本語')
    language.lang = t('en', 'ja')
    refresh.textContent = t('再読込', 'Reload')
    void reload()
  }
} else {
  refresh.disabled = language.disabled = true
  draw('offline')
}
