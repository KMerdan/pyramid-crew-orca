// The file is untrusted, even if its name looks familiar. Never display a malformed
// or differently scoped document, raw exceptions or the focused host context.
const safe = (ok) => { if (!ok) throw new Error('invalid') }
const keys = (row, names) => {
  safe(row && typeof row === 'object' && !Array.isArray(row))
  safe(Object.keys(row).sort().join(' ') === names.split(' ').sort().join(' '))
}
const text = (value, size = 200) => {
  safe(typeof value === 'string' && value.trim() === value && value && [...value].length <= size)
  safe(!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]|(?:^|\s)(?:[/~]|[a-z]:\\)|GUARD-|CTX-|orca_session_id:|(?:run|task|ctx|msg)_[0-9a-f]{12}|https?:\/\//i.test(value))
}
const digest = (value, length) => typeof value === 'string' && value.length === length && /^[0-9a-f]+$/.test(value)
const node = (value) => typeof value === 'string' && /^[A-Z][A-Z0-9-]{0,79}$/.test(value)
const time = (value) => {
  safe(typeof value === 'string' && new Date(value).toISOString().replace('.000Z', 'Z') === value &&
    value.length === 20 && Date.parse(value) <= Date.now() + 60000)
}

function briefing(row, basis, nodes) {
  keys(row, 'basis as_of chat run goal criteria members approval handoff question conclusion scope')
  safe(row.basis === basis)
  time(row.as_of)
  for (const item of [row.chat, row.run, row.goal, row.question, row.conclusion]) if (item !== null) text(item)
  for (const items of [row.criteria, row.members, row.scope]) safe(Array.isArray(items) && items.length <= 16)
  row.criteria.forEach(item => text(item))
  const names = new Set(['Orchestrator', 'You'])
  for (const member of row.members) {
    keys(member, 'name role state node task dispatch')
    text(member.name, 40)
    text(member.role, 80)
    safe(!names.has(member.name) && nodes.has(member.node))
    names.add(member.name)
    safe(['working', 'waiting', 'reported', 'offline', 'unknown'].includes(member.state))
    if (member.task !== null) {
      safe(row.run !== null)
      text(member.task, 60)
    }
    if (member.dispatch !== null) {
      safe(member.task !== null)
      text(member.dispatch, 60)
    }
  }
  if (row.approval !== null) {
    keys(row.approval, 'decision status source')
    safe(['pending', 'approved', 'declined'].includes(row.approval.status))
    text(row.approval.decision)
    text(row.approval.source)
  }
  if (row.handoff !== null) {
    keys(row.handoff, 'from to action')
    safe(names.has(row.handoff.from) && names.has(row.handoff.to))
    text(row.handoff.action)
  }
  for (const item of row.scope) {
    keys(item, 'node label')
    safe(nodes.has(item.node))
    text(item.label)
  }
}

export function decode(content) {
  safe(content.kind === 'text' && typeof content.text === 'string' && content.text.length <= 65536)
  const view = JSON.parse(content.text)
  keys(view, 'schema workspace location candidate intent graph_version plan_revision lifecycle closure_ready tasks basis summary as_of')
  safe(view.schema === 'pyramid-crew-view-v1' && digest(view.workspace, 64) && digest(view.location, 16) &&
    digest(view.basis, 64) && node(view.intent))
  safe(typeof view.candidate === 'string' && /^[0-9a-f]{12,64}$/.test(view.candidate))
  for (const n of [view.plan_revision, view.graph_version]) safe(Number.isSafeInteger(n) && n >= 1)
  safe(['active', 'completed', 'archived'].includes(view.lifecycle) && typeof view.closure_ready === 'boolean')
  time(view.as_of)
  const nodes = new Set()
  safe(Array.isArray(view.tasks) && view.tasks.length && view.tasks.length <= 16)
  for (const task of view.tasks) {
    keys(task, 'id gate claimed execution verification proof_gap')
    safe(node(task.id) && !nodes.has(task.id))
    nodes.add(task.id)
    safe([task.gate, task.claimed, task.proof_gap].every(flag => typeof flag === 'boolean'))
    safe(['planned', 'working', 'paused', 'implemented', 'needs-rework'].includes(task.execution))
    safe(['unverified', 'pending', 'failed', 'passed'].includes(task.verification))
    safe(!task.proof_gap || ['pending', 'failed'].includes(task.verification))
  }
  if (view.summary !== null) {
    briefing(view.summary, view.basis, nodes)
    safe(view.summary.as_of <= view.as_of)
  }
  return view
}

async function scope(workspaceId) {
  const bytes = new TextEncoder().encode(workspaceId)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('')
}

// A workspace event can arrive before the corresponding readContext update.
// Clear synchronously and discard *all* delayed results, including A → B → A.
export function observe(api, publish) {
  let generation = 0
  let active
  const newest = new Map()
  let expiry
  const context = () => api.host.call('workspace.readContext')
  const refresh = async () => {
    const token = ++generation
    clearTimeout(expiry)
    publish('loading')
    try {
      const [focused, file] = await Promise.all([context(), api.document.get()])
      if (token !== generation) return
      const id = focused?.workspaceId
      if (!id || (active !== undefined && id !== active)) return publish('workspace')
      if (!Number.isSafeInteger(file.version) || file.version < 0) return publish('workspace')
      const view = decode(file.content)
      const workspace = await scope(id)
      if (token !== generation) return
      const current = await context()
      if (token !== generation) return
      if (workspace !== view.workspace || id !== current?.workspaceId) return publish('workspace')
      // Only fully verified reads can advance this workspace's document version.
      if (file.version < (newest.get(workspace) ?? 0)) return publish('workspace')
      newest.set(workspace, file.version)
      const observed = view.summary?.as_of ?? view.as_of
      const remaining = Date.parse(observed) + 15 * 60000 - Date.now()
      if (remaining > 0) expiry = setTimeout(refresh, remaining)
      publish(remaining > 0 ? 'snapshot' : 'stale', view)
    } catch (error) {
      if (token === generation) publish(['capability_denied', 'not_permitted'].includes(error?.code) ? 'denied' :
        error?.message === 'invalid' || error instanceof SyntaxError || error instanceof RangeError ? 'invalid' : 'offline')
    }
  }
  api.on('workspace.changed', ({ context }) => {
    active = context?.workspaceId ?? null
    void refresh()
  })
  api.document.onDidChange(() => { void refresh() })
  return refresh
}
