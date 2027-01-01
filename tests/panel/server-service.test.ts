import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { runTag, type LaunchRecord, type LocalWorkspace, type StarterDeps } from '../../panel/facts.ts'
import type { BoardReading } from '../../panel/server/core.ts'
import { createService } from '../../panel/server/service.ts'
import type { Starter } from '../../panel/start/index.ts'
import { agent, AWAY, core, HERE, hex, LAUNCH, launch, NOW, orca, run, task, worker, workspace, world, type World } from './server-fixture.ts'

function setup(now: Partial<World> = {}, options: {
  records?: LaunchRecord[]; readCore?: (root: string) => Promise<BoardReading>; launch?: (deps: StarterDeps, at: LocalWorkspace) => ReturnType<Starter['launch']>
} = {}) {
  const state = {
    focus: workspace() as LocalWorkspace | null, world: world(now), records: new Map((options.records ?? []).map((one) => [one.id, one])),
    posts: [] as number[], opened: [] as string[], terminals: true, full: false, reads: 0, deps: null as unknown as StarterDeps,
  }
  const { cli, calls } = orca(state.world)
  const service = createService({
    cli, pluginDir: 'plugin', now: () => NOW, burstMs: 5,
    host: {
      workspace: async () => state.focus,
      focusTerminal: async (id) => { state.opened.push(id); if (!state.terminals) throw new Error('gone'); return true },
      openWorkspace: async (id) => { state.opened.push(id); return true },
      changed: (at) => state.posts.push(at),
    },
    readCore: async (root) => { state.reads++; return options.readCore?.(root) ?? { state: 'none' } },
    store: { list: async () => [...state.records.values()], put: async (one) => { if (state.full) throw new Error('full'); state.records.set(one.id, one) } },
    createStarter: (deps) => {
      state.deps = deps
      return {
        agents: async () => [], propose: async () => ({ status: 'refused', code: 'nothing-ready', nodes: [] }),
        launch: (at) => options.launch!(deps, at),
      }
    },
  })
  return { state, service, calls }
}
const gate = () => { let open = () => {}; const wait = new Promise<void>((resolve) => { open = resolve }); return { wait, open } }
const wanted = { proposalId: 'p', slots: 3, agent: 'claude', model: null }

test('a late reply of the workspace left behind is dropped', async () => {
  const slow = gate()
  const { state, service } = setup({
    runs: [run(1, 'Here'), run(2, 'Away')], workers: [worker(1), worker(2, { run: 2, at: AWAY })], tasks: { 1: [task(1)], 2: [task(2)] },
  }, { readCore: async (root) => {
    const title = root.endsWith('here') ? 'Plan here' : 'Plan away'
    if (root.endsWith('here')) await slow.wait
    return core({ title })
  } })
  const first = service.board()
  await delay(5)
  state.focus = workspace(AWAY)
  const second = await service.board()
  slow.open()
  for (const board of [await first, second]) {
    assert.deepEqual([board.workspace?.name, board.project.title, board.runs.map((one) => one.objective)], ['away', 'Plan away', ['Away']])
  }
})

test('an owner who keeps switching gets an error, not a wrong board', async () => {
  const { state, service } = setup({}, { readCore: async () => {
    state.focus = workspace(state.focus?.id === HERE ? AWAY : HERE)
    return { state: 'none' }
  } })
  await assert.rejects(service.board())
})

test('no focused workspace is an empty board', async () => {
  const { state, service, calls } = setup()
  state.focus = null
  assert.equal((await service.board()).workspace, null)
  assert.deepEqual(calls, [])
})

test('callers share one read until something changes', async () => {
  const slow = gate()
  const { state, service } = setup({}, { readCore: async () => { await slow.wait; return { state: 'none' } } })
  const two = [service.board(), service.board()]
  await delay(5)
  assert.equal(state.reads, 1)
  service.changed()
  const after = service.board()
  await delay(1)
  assert.equal(state.reads, 2)
  slow.open()
  await Promise.all([...two, after])
  await service.board()
  assert.equal(state.reads, 3, 'nothing is cached between reads')
})

test('a burst of events is one message and nothing is sent by itself', async () => {
  const { state, service } = setup()
  for (let n = 0; n < 20; n++) service.changed()
  await delay(20)
  assert.deepEqual(state.posts, [NOW])
  service.changed()
  await delay(20)
  assert.equal(state.posts.length, 2)
  service.changed()
  service.stop()
  await delay(20)
  assert.equal(state.posts.length, 2)
})

test('opening uses the terminal, else the workspace, and only what this board shows', async () => {
  const { state, service } = setup({ workers: [worker(1, { handle: 'term_1' }), worker(2)], tasks: { 1: [task(1), task(2)] } })
  assert.deepEqual((await service.board()).runs[0].members.map((one) => one.opens), ['terminal', 'workspace'])
  assert.deepEqual(await service.open({ key: `ctx_${hex(1)}` }), { shown: 'terminal' })
  assert.deepEqual(await service.open({ key: `ctx_${hex(2)}` }), { shown: 'workspace' })
  state.terminals = false
  assert.deepEqual(await service.open({ key: `ctx_${hex(1)}` }), { shown: 'workspace' })
  assert.deepEqual(state.opened, ['term_1', HERE, 'term_1', HERE])
  assert.deepEqual(await service.open({ key: 'other' }), { shown: null })
  state.focus = workspace(AWAY)
  assert.deepEqual(await service.open({ key: `ctx_${hex(1)}` }), { shown: null })
  for (const input of [null, {}, { key: 4 }]) assert.deepEqual(await service.open(input), { shown: null })
})

test('a team blocks another one until it has settled or its owner said so', async () => {
  const busy = async (now: Partial<World>, records: LaunchRecord[] = [], facts: BoardReading = { state: 'none' }) => {
    const { state } = setup({ runs: [], ...now }, { records })
    return state.deps.teamRunning(workspace(), facts)
  }
  const tagged = [run(1, runTag(LAUNCH))]
  const done = { runs: tagged, workers: [worker(1, { state: 'succeeded' })], tasks: { 1: [task(1, 'completed')] } }
  assert.equal(await busy({}), false)
  assert.equal(await busy({}, [launch({ status: 'starting', sessionId: null })]), true)
  assert.equal(await busy({}, [launch({ status: 'uncertain', sessionId: null })]), true)
  assert.equal(await busy({}, [launch()]), true, 'its Run has not appeared')
  assert.equal(await busy({ agents: [] }, [launch()]), true, 'also when its coordinator is gone')
  assert.equal(await busy({ runs: tagged }, [launch()]), true)
  const quiet = { ...done, agents: [agent('boss', 'done')] }
  assert.equal(await busy(quiet, [launch()]), true, 'every worker ended, but the work is not checked')
  assert.equal(await busy(quiet, [launch()], core({ verified: ['TASK-1'] })), false)
  assert.equal(await busy(quiet, [launch({ status: 'dismissed' })]), false)
  assert.equal(await busy({ agents: [agent('boss', 'done')] }, [launch({ id: 'abcdef012346', status: 'failed' }), launch({ status: 'dismissed' })]), false)
  assert.equal(await busy({}, [launch({ status: 'dismissed' })]), true, 'its chat works again')
  assert.equal(await busy({}, [launch({ workspaceId: AWAY })]), false)
  assert.equal(await busy({ runs: [run(1)], workers: [worker(1)], tasks: { 1: [task(1)] } }), true, 'a team started elsewhere counts')
  assert.equal(await busy({ fail: { 'orchestration run-list': 'x' } }), true)
  assert.equal(await busy({ fail: { '': 'runtime_unavailable' } }), true)
})

test('dismissing looks for the Run again first', async () => {
  const lost = launch({ status: 'uncertain', sessionId: null })
  const { state, service } = setup({ runs: [] }, { records: [lost] })
  state.world.runs = [run(1, runTag(LAUNCH))]
  state.world.workers = [worker(1)]
  state.world.tasks = { 1: [task(1)] }
  assert.deepEqual(await service.dismiss({ launchId: LAUNCH }), { dismissed: false })
  state.world.runs = []
  state.world.workers = []
  state.world.fail = { 'orchestration run-list': 'x' }
  assert.deepEqual(await service.dismiss({ launchId: LAUNCH }), { dismissed: false })
  state.world.fail = {}
  state.focus = workspace(AWAY)
  assert.deepEqual(await service.dismiss({ launchId: LAUNCH }), { dismissed: false })
  state.focus = workspace()
  assert.equal(state.records.get(LAUNCH)?.status, 'uncertain')
  assert.deepEqual(await service.dismiss({ launchId: LAUNCH }), { dismissed: true })
  assert.deepEqual([state.records.get(LAUNCH)?.status, (await service.board()).runs], ['dismissed', []])
  service.stop()
})

test('a stalled team with a Run is dismissed by its launch, which frees the next one', async () => {
  const { state, service } = setup({ runs: [run(1, runTag(LAUNCH))], workers: [worker(1, { state: 'succeeded' })],
    tasks: { 1: [task(1, 'completed')] }, agents: [agent('boss', 'done')] }, { records: [launch()] })
  const [team] = (await service.board()).runs
  assert.deepEqual([team.id, team.state, team.dismissable], [`run_${hex(1)}`, 'stalled', true])
  assert.deepEqual(await service.dismiss({ launchId: team.id }), { dismissed: false })
  state.world.agents = [agent('boss')]
  assert.deepEqual(await service.dismiss({ launchId: LAUNCH }), { dismissed: false }, 'its coordinator works again')
  state.world.agents = [agent('boss', 'done')]
  assert.deepEqual(await service.dismiss({ launchId: team.launchId }), { dismissed: true })
  const [after] = (await service.board()).runs
  assert.deepEqual([after.state, await state.deps.teamRunning(workspace(), { state: 'none' })], ['settled', false])
  service.stop()
})

test('the owner can look at the workspace of a launch whose chat is gone', async () => {
  for (const record of [launch(), launch({ status: 'uncertain', sessionId: null }), launch({ status: 'starting', sessionId: null })]) {
    const { state, service } = setup({ runs: [], agents: [] }, { records: [record] })
    const [lost] = (await service.board()).runs
    assert.deepEqual([lost.dismissable, lost.coordinator?.key, lost.coordinator?.opens, lost.coordinator?.chat], [true, LAUNCH, 'workspace', null])
    assert.deepEqual(await service.open({ key: LAUNCH }), { shown: 'workspace' })
    assert.deepEqual(state.opened, [HERE])
  }
  const appeared = setup({ runs: [run(1, runTag(LAUNCH))], agents: [] }, { records: [launch()] })
  assert.equal((await appeared.service.board()).runs[0].coordinator?.opens, 'workspace')
  assert.deepEqual(await appeared.service.open({ key: LAUNCH }), { shown: 'workspace' })
})

test('a launch whose outcome could not be stored becomes the owner\'s to settle', async () => {
  const { state, service } = setup({ runs: [] }, { launch: async (deps) => {
    await deps.store.put(launch({ status: 'starting', sessionId: null, at: NOW }))
    state.full = true
    await deps.store.put(launch({ at: NOW })).catch(() => {})
    return { status: 'launched', launchId: LAUNCH }
  } })
  await service.launch(wanted)
  const [team] = (await service.board()).runs
  assert.deepEqual([team.state, team.dismissable], ['unknown', true])
  service.stop()
})

test('a launch is refused when the owner switched before it started', async () => {
  let launched = 0
  const start = async (deps: StarterDeps, at: LocalWorkspace) => {
    await deps.store.put(launch({ status: 'starting', workspaceId: at.id, sessionId: null, at: NOW }))
    launched++
    return { status: 'launched', launchId: LAUNCH } as const
  }
  const { state, service } = setup({ runs: [] }, { launch: async (deps, at) => { if (moves) state.focus = workspace(AWAY); return start(deps, at) } })
  let moves = true
  assert.deepEqual(await service.launch(wanted), { status: 'refused', code: 'stale', nodes: [] })
  assert.deepEqual([launched, state.records.size], [0, 0])
  moves = false
  state.focus = workspace()
  assert.equal((await service.launch(wanted)).status, 'launched')
  assert.equal((await service.board()).runs[0].state, 'starting', 'this process is still launching it')
  service.stop()
})

test('bad input and unusable workspaces never reach the starter', async () => {
  const { state, service } = setup({}, { launch: async () => { throw new Error('reached') } })
  const code = async (input: unknown) => { const reply = await service.launch(input); return 'code' in reply ? reply.code : reply.status }
  for (const input of [null, {}, { ...wanted, slots: 1.5 }, { ...wanted, model: 4 }, { ...wanted, agent: null }]) assert.equal(await code(input), 'invalid')
  assert.deepEqual(await service.proposal({ slots: 'x' }), { status: 'refused', code: 'invalid', nodes: [] })
  state.focus = { ...workspace(), isLocal: false }
  assert.equal(await code(wanted), 'remote-workspace')
  state.focus = null
  assert.equal(await code(wanted), 'no-workspace')
})
