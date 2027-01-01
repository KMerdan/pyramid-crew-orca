import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { createCoreReader, findRuntime, SUPPORTED } from '../../panel/server/core.ts'

const base = await realpath(await mkdtemp(join(tmpdir(), 'crew-core-')))
after(() => rm(base, { recursive: true }))
const folder = async (...parts: string[]) => { const path = join(base, ...parts); await mkdir(path, { recursive: true }); return path }
const cache = (home: string, host: string, version: string) => folder(home, host, 'plugins/cache/kmerdan-skills/pyramid-task', version)
const project = await folder('project')

test('the supported versions are those of the packaged reader, newest first', async () => {
  const source = await readFile(new URL('../../core_reader.py', import.meta.url), 'utf8')
  const readers = [...source.match(/^READERS = \((.*)\)$/m)![1].matchAll(/"([^"]+)"/g)].map((one) => one[1])
  assert.deepEqual([...readers].reverse(), SUPPORTED)
})

test('the newest supported copy of either host is used', async () => {
  const old = await cache('home-a', '.claude', '5.3.0')
  await cache('home-a', '.claude', '9.0.0')
  assert.deepEqual(await findRuntime(project, '', join(base, 'home-a')), { path: old })
  const latest = await cache('home-a', '.codex', '5.4.0')
  assert.deepEqual(await findRuntime(project, '', join(base, 'home-a')), { path: latest })
})

test('nothing installed and nothing supported are different answers', async () => {
  assert.equal(await findRuntime(project, '', join(base, 'home-none')), 'core-missing')
  await cache('home-b', '.codex', '5.1.1')
  assert.equal(await findRuntime(project, '', join(base, 'home-b')), 'core-unsupported')
})

test('the setting wins, never falls back and never points into the project', async () => {
  const home = join(base, 'home-a')
  const pin = await folder('pin')
  assert.deepEqual(await findRuntime(project, pin, home), { path: pin })
  assert.equal(await findRuntime(project, join(base, 'absent'), home), 'core-missing')
  assert.equal(await findRuntime(project, 'pin', home), 'core-missing')
  const planted = await folder('project', 'vendor')
  assert.equal(await findRuntime(project, planted, home), 'core-missing')
  await symlink(planted, join(base, 'link'))
  assert.equal(await findRuntime(project, join(base, 'link'), home), 'core-missing')
})

async function python(name: string, script: string) {
  const path = join(await folder('bin'), name)
  await writeFile(path, `#!/bin/sh\n${script}\n`)
  await chmod(path, 0o755)
  return path
}
const reader = (pythonPath: string, coreRuntime = join(base, 'pin')) => createCoreReader({
  pluginDir: base, home: base, env: { PATH: process.env.PATH, ORCA_SECRET: 'x' }, settings: async () => ({ coreRuntime, pythonPath }),
})

test('a reading that changed underneath is tried once more', async () => {
  const count = join(base, 'count')
  const settles = await python('settles', `if [ -e ${count} ]; then echo '{"state":"none"}'; else touch ${count}; echo '{"state":"unreadable","problem":"core-changed"}'; fi`)
  assert.deepEqual(await reader(settles)(project, 3), { state: 'none' })
  const busy = await python('busy', `echo x >> ${count}-busy; echo '{"state":"unreadable","problem":"core-changed"}'`)
  assert.deepEqual(await reader(busy)(project, 3), { state: 'unreadable', problem: 'core-changed' })
  assert.equal((await readFile(`${count}-busy`, 'utf8')).length, 4)
})

test('Python runs outside the project without this process\'s environment', async () => {
  const seen = join(base, 'seen')
  await reader(await python('seen-by', `{ pwd -P; env; echo "$@"; } > ${seen}; echo '{"state":"none"}'`))(project, 4)
  const text = await readFile(seen, 'utf8')
  assert.equal(text.split('\n')[0], base)
  assert.doesNotMatch(text, /ORCA_SECRET/)
  assert.match(text, /-E -s -B .*crew_board\.py --project .*project --runtime .*pin --slots 4/)
})

test('a broken or planted Python is named as such', async () => {
  const missing = { state: 'unreadable', problem: 'python-missing' }
  assert.deepEqual(await reader(join(base, 'no-python'))(project, 3), missing)
  assert.deepEqual(await reader(await python('silent', 'exit 1'))(project, 3), missing)
  assert.deepEqual(await reader(join(project, 'python3'))(project, 3), missing)
  assert.deepEqual(await reader('python3')(join(base, 'gone'), 3), { state: 'unreadable', problem: 'core-unreadable' })
})

test('without a setting, known places are tried when PATH has no usable python3', async () => {
  const old = await folder('old-path'), none = await folder('no-path')
  const tries = join(base, 'tries')
  await writeFile(join(old, 'python3'), `#!/bin/sh\necho old >> ${tries}\necho '{"state":"unreadable","problem":"python-missing"}'\n`)
  await chmod(join(old, 'python3'), 0o755)
  const good = await python('good', `echo good >> ${tries}; echo '{"state":"none"}'`)
  const missing = { state: 'unreadable', problem: 'python-missing' }
  const from = (PATH: string, pythons: string[], pythonPath = '') => createCoreReader({
    pluginDir: base, home: base, env: { PATH }, pythons, settings: async () => ({ coreRuntime: join(base, 'pin'), pythonPath }),
  })
  const read = from(old, [join(base, 'absent'), good])
  assert.deepEqual([await read(project, 3), await read(project, 3)], [{ state: 'none' }, { state: 'none' }])
  assert.deepEqual((await readFile(tries, 'utf8')).split('\n').filter(Boolean), ['old', 'good', 'good'], 'the one that worked is kept')
  assert.deepEqual(await from(none, [good])(project, 3), { state: 'none' })
  assert.deepEqual(await from(none, [join(base, 'absent')])(project, 3), missing)
  assert.deepEqual(await from(old, [good], join(old, 'python3'))(project, 3), missing, 'a setting never falls back')
})
