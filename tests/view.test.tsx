// Orca's offline SDK, no runtime access. The agent:read probe is test-only.
import { host, Text } from 'orca'
import { assert, mockEditorHost, mockHost, mount, test } from 'orca/testing'
import { decode } from '../view/snapshot.js'

test('direct liveness needs agent:read and provides no Core audit or Dispatch', async () => {
  for (const granted of [false, true]) {
    const capabilities = granted ? ['workspace:read', 'agent:read'] : ['workspace:read']
    const stub = mockHost({ capabilities, results: {
      'agents.list': { agents: [{ terminalId: 'test', state: 'done', stateStartedAt: 1, agent: null,
        title: null, sessionId: null, task: { title: 'Shared title' } }] },
    } })
    let state: string | undefined
    const panel = await mount({
      setup() {
        void host.call('agents.list', { workspaceId: 'fixture' }).then(value => {
          state = value.agents[0].state
        }, () => { state = 'unknown' })
      },
      default: () => <Text>Probe</Text>,
    }, { host: stub })
    assert.equal(state, granted ? 'done' : 'unknown')
    assert.deepEqual(stub.refusals.map(r => r.code), granted ? [] : ['capability_denied'])
    assert.deepEqual(stub.data(), { storage: {}, settings: {}, secrets: {} })
    await panel.unmount()
  }
})

test('the document stream replaces read-only observations and never posts edits', async () => {
  const view = {
    schema: 'pyramid-crew-view-v1', as_of: '2022-01-01T00:00:00Z', basis: 'a'.repeat(64),
    workspace: 'b'.repeat(64), location: 'c'.repeat(16), candidate: 'd'.repeat(64),
    intent: 'INTENT-001', graph_version: 1, plan_revision: 1, lifecycle: 'active', closure_ready: false,
    tasks: [{ id: 'TASK-101', gate: false, claimed: false, execution: 'implemented', verification: 'pending', proof_gap: false }],
    summary: null,
  }
  const editor = mockEditorHost({ text: JSON.stringify(view) }, { readOnly: true })
  try {
    const file = editor.orca.document!
    const audits: string[] = []
    file.onDidChange(doc => audits.push(decode(doc.content).tasks[0].verification))
    await file.get()
    view.tasks[0].verification = 'failed'
    editor.replace(JSON.stringify(view))
    await editor.flush()
    assert.deepEqual(audits, ['pending', 'failed'])
    assert.deepEqual(editor.edits, [])
  } finally {
    editor.dispose()
  }
})
