// Chooses the trusted Pyramid Task copy and reads the project through crew_board.py.
import { execFile } from 'node:child_process'
import { readdir, realpath } from 'node:fs/promises'
import { isAbsolute, join, relative } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import type { CoreFacts, CoreReading } from '../facts.ts'
import type { Problem } from '../protocol.ts'

/** The contract's facts plus what tells that a team is over. verified also names outcomes and the intent. */
export interface BoardFacts extends CoreFacts { verified: string[]; gates: { id: string; covers: string[] }[] }
export type BoardReading = Exclude<CoreReading, { state: 'ready' }> | { state: 'ready'; facts: BoardFacts }

/** core_reader.py's READERS, newest first. A test compares the two. */
export const SUPPORTED = ['5.4.0', '5.3.0']

const unreadable = (problem: Problem): BoardReading => ({ state: 'unreadable', problem })

function inside(folder: string, root: string) {
  const path = relative(root, folder)
  return path === '' || (!path.startsWith('..') && !isAbsolute(path))
}

/** The setting wins and never falls back: a wrong choice must be visible. */
export async function findRuntime(root: string, setting: string, home: string): Promise<{ path: string } | Problem> {
  const project = await realpath(root)
  const trusted = async (folder: string) => {
    const path = await realpath(folder).catch(() => null)
    return path && !inside(path, project) ? path : null
  }
  if (setting) {
    const path = isAbsolute(setting) ? await trusted(setting) : null
    return path ? { path } : 'core-missing'
  }
  let other = false
  const caches = ['.claude', '.codex'].map((host) => join(home, host, 'plugins/cache/kmerdan-skills/pyramid-task'))
  const installed = await Promise.all(caches.map((folder) => readdir(folder).catch(() => [] as string[])))
  for (const version of SUPPORTED) {
    for (const [index, versions] of installed.entries()) {
      if (!versions.includes(version)) { other ||= versions.length > 0; continue }
      const path = await trusted(join(caches[index], version))
      if (path) return { path }
    }
  }
  return other ? 'core-unsupported' : 'core-missing'
}

export interface CoreSettings { coreRuntime: string; pythonPath: string }

export interface CoreDeps {
  pluginDir: string
  home: string
  env: Record<string, string | undefined>
  settings(): Promise<CoreSettings>
  /** Where to look when PATH has no usable python3. Orca started from the Dock gets a short PATH. */
  pythons?: string[]
}

export function createCoreReader({ pluginDir, home, env, settings, pythons = [
  '/opt/homebrew/bin/python3', '/usr/local/bin/python3', join(home, '.local/bin/python3'),
] }: CoreDeps) {
  let found = 'python3'

  function run(python: string, root: string, runtime: string, slots: number): Promise<BoardReading> {
    const kept = Object.fromEntries(['PATH', 'TMPDIR', 'LANG'].flatMap((name) => env[name] ? [[name, env[name]]] : []))
    const args = ['-E', '-s', '-B', join(pluginDir, 'crew_board.py'), '--project', root, '--runtime', runtime, '--slots', String(slots)]
    return new Promise((resolve) => {
      // Never start in the project: Python and Core must not pick up files from it.
      execFile(python, args, { cwd: pluginDir, env: { ...kept, HOME: home }, timeout: 45_000, maxBuffer: 16 * 1024 * 1024 },
        (error, stdout) => {
          try { return resolve(JSON.parse(stdout)) } catch { /* crew_board.py always answers, so Python itself failed. */ }
          resolve(unreadable(error?.killed ? 'core-unreadable' : 'python-missing'))
        })
    })
  }

  return async function readCore(root: string, slots: number): Promise<BoardReading> {
    const { coreRuntime, pythonPath } = await settings()
    try {
      const runtime = await findRuntime(root, coreRuntime, home)
      if (typeof runtime === 'string') return unreadable(runtime)
      if (pythonPath && (!isAbsolute(pythonPath) || inside(pythonPath, await realpath(root)))) return unreadable('python-missing')
      const read = async () => {
        if (pythonPath) return run(pythonPath, root, runtime.path, slots)
        let reading = await run(found, root, runtime.path, slots)
        for (const python of ['python3', ...pythons].filter((one) => one !== found)) {
          if (reading.state !== 'unreadable' || reading.problem !== 'python-missing') break
          reading = await run(found = python, root, runtime.path, slots)
        }
        return reading
      }
      const first = await read()
      // A team writes often and briefly. One more look avoids a flickering board.
      if (first.state !== 'unreadable' || first.problem !== 'core-changed') return first
      await delay(400)
      return await read()
    } catch {
      return unreadable('core-unreadable')
    }
  }
}
