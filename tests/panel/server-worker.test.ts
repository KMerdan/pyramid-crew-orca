import assert from 'node:assert/strict'
import { test } from 'node:test'
import activate, { deactivate } from '../../panel/worker.ts'
import { AWAY } from './server-fixture.ts'

// A remote workspace keeps this test away from the real CLI and from Python.
function host() {
  const handlers = new Map<string, (input: unknown, context: unknown) => Promise<any>>()
  const events: string[] = [], logs: string[] = [], calls: string[] = []
  let fail = false
  const orca = {
    host: { async call(name: string) {
      calls.push(name)
      if (fail) throw new Error('/Users/someone/secret')
      if (name === 'workspace.readContext') return { workspaceId: 'identity:wt2:local:x', displayName: 'Far', branch: 'main' }
      if (name === 'workspace.list') return { workspaces: [{ id: 'identity:wt2:local:x', kind: 'worktree', projectId: 'repo', path: AWAY.split('::')[1], hostId: 'other-computer' }] }
      throw new Error('unexpected ' + name)
    } },
    panels: { handle: (name: string, handler: any) => handlers.set(name, handler), post() {} },
    events: { on: (name: string) => events.push(name) },
    log: (text: string) => logs.push(text),
  }
  return { orca: orca as any, handlers, events, logs, calls, breakHost: () => { fail = true } }
}
const team = { panel: { surface: 'panel', contributionId: 'team' } }

test('the worker answers all six requests, for its own panel only', async () => {
  const { orca, handlers, events, logs, breakHost } = host()
  activate(orca)
  assert.deepEqual([...handlers.keys()].sort(), ['crew.agents', 'crew.board', 'crew.dismiss', 'crew.launch', 'crew.open', 'crew.proposal'])
  assert.deepEqual(events.sort(), ['agent.status.changed', 'workspace.changed'])
  const board = await handlers.get('crew.board')!(null, team)
  assert.deepEqual([board.workspace.name, board.problems], ['Far', ['remote-workspace']])
  assert.doesNotMatch(JSON.stringify(board), /someone|repo::/)
  for (const panel of [{ surface: 'editor', contributionId: 'team' }, { surface: 'panel', contributionId: 'other' }]) {
    await assert.rejects(handlers.get('crew.launch')!(null, { panel }), { code: 'not_permitted' })
  }
  breakHost()
  await assert.rejects(handlers.get('crew.board')!(null, team), (error: Error) => !/someone/.test(error.message))
  assert.deepEqual(logs, ['crew.board failed'])
  deactivate()
})
