import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { OrcaCliError } from '../../panel/facts.ts'
import { cliEnv, createCli, findCli } from '../../panel/server/orca.ts'

const box = await mkdtemp(join(tmpdir(), 'crew cli '))
after(() => rm(box, { recursive: true }))

async function fake(name: string, body: string) {
  const bin = join(box, name, 'bin')
  await mkdir(bin, { recursive: true })
  await writeFile(join(bin, 'orca'), `#!/bin/sh\n${body}\n`)
  await chmod(join(bin, 'orca'), 0o755)
  return { ORCA_APP_RESOURCES_PATH: join(box, name), HOME: '/home/x' }
}
const failure = (code: string, lost: boolean) => (error: unknown) => {
  assert.ok(error instanceof OrcaCliError)
  assert.deepEqual([error.code, error.lost, error.message], [code, lost, code])
  return true
}

test('the resources folder wins and a missing CLI has a fixed code', async () => {
  const env = await fake('one', 'true')
  const other = await fake('two', 'true')
  const named = join(other.ORCA_APP_RESOURCES_PATH, 'bin')
  assert.equal(await findCli({ ...env, ORCA_CLI_BIN_DIR: named }), join(box, 'one/bin/orca'))
  assert.equal(await findCli({ ORCA_APP_RESOURCES_PATH: '/nowhere', ORCA_CLI_BIN_DIR: named }), join(named, 'orca'))
  assert.equal(await findCli({ ORCA_CLI_COMMAND: 'orca' }), null)
  await assert.rejects(createCli({})(['x']), failure('cli_missing', false))
})

test('arguments reach the CLI as written, always for this machine and without caller identity', async () => {
  const env = await fake('echo', `printf '{"ok":true,"result":["%s","%s","%s","%s","%s"]}' "$1" "$2" "$3" "$4" "$ORCA_CLI_COMMAND$ORCA_SESSION_ID"`)
  const cli = createCli({ ...env, ORCA_CLI_COMMAND: '/other/orca', ORCA_SESSION_ID: 'me' })
  assert.deepEqual(await cli(['a b; $(id)']), ['a b; $(id)', '--environment', 'local', '--json', ''])
  const trimmed = cliEnv('/x/orca', { ...env, ORCA_USER_DATA_PATH: '/profile', SECRET: 's' })
  assert.equal(trimmed.ORCA_USER_DATA_PATH, '/profile')
  assert.ok(!('SECRET' in trimmed))
})

test('a refusal keeps its code, a lost reply says so, and no output leaks', async () => {
  const refuse = (code: string) => `printf '{"ok":false,"error":{"code":"${code}","message":"/Users/private"}}'; exit 1`
  await assert.rejects(createCli(await fake('refused', refuse('run_not_found')))([]), failure('run_not_found', false))
  await assert.rejects(createCli(await fake('gone', refuse('runtime_unavailable')))([]), failure('runtime_unavailable', true))
  await assert.rejects(createCli(await fake('text', 'echo /Users/private; exit 3'))([]), failure('no_reply', true))
  await assert.rejects(createCli(await fake('slow', 'exec sleep 5'))([], { timeoutMs: 100 }), failure('timeout', true))
  await assert.rejects(createCli(await fake('big', `printf '{"ok":true,"result":"%0200d"}' 1`), 64)([]), failure('no_reply', true))
  await assert.rejects(createCli(await fake('abort', 'exec sleep 5'))([], { signal: AbortSignal.timeout(100) }), failure('cancelled', true))
})
