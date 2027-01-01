// Orca's own CLI, for what the plugin host API leaves out. Always this machine's Orca.
import { execFile } from 'node:child_process'
import { constants } from 'node:fs'
import { access } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'
import { OrcaCliError, type OrcaCli } from '../facts.ts'

type Env = Record<string, string | undefined>

// Orca's own list of codes after which a request may still have taken effect.
const UNKNOWN_OUTCOME = new Set([
  'runtime_unavailable', 'remote_runtime_unavailable', 'runtime_timeout',
  'invalid_runtime_response', 'delivery_in_progress',
])

/** Orca names its resources folder for a plugin worker. The other two are for hosts that ship only a shim. */
export async function findCli(env: Env = process.env): Promise<string | null> {
  const names = process.platform === 'win32' ? ['orca.exe'] : ['orca', 'orca-ide']
  const folders = [env.ORCA_APP_RESOURCES_PATH && join(env.ORCA_APP_RESOURCES_PATH, 'bin'), env.ORCA_CLI_BIN_DIR]
  const found = folders.flatMap((folder) => folder ? names.map((name) => join(folder, name)) : [])
  for (const file of [...found, env.ORCA_CLI_COMMAND]) {
    if (!file || !isAbsolute(file)) continue
    if (await access(file, constants.X_OK).then(() => true, () => false)) return file
  }
  return null
}

/** No ORCA_* caller identity: the launcher would hand over to ORCA_CLI_COMMAND or act as some chat. */
export function cliEnv(cli: string, env: Env = process.env): Record<string, string> {
  const kept: Record<string, string> = {
    HOME: env.HOME || homedir(),
    PATH: `${dirname(cli)}:/usr/bin:/bin:/usr/sbin:/sbin`,
  }
  for (const name of ['TMPDIR', 'LANG', 'ORCA_USER_DATA_PATH', 'SYSTEMROOT', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE']) {
    const value = env[name]
    if (value) kept[name] = value
  }
  return kept
}

export function createCli(env: Env = process.env, maxBuffer = 16 * 1024 * 1024): OrcaCli {
  let found: Promise<string | null> | undefined
  return async (args, { timeoutMs = 15_000, signal } = {}) => {
    const cli = await (found ??= findCli(env))
    if (!cli) {
      found = undefined
      throw new OrcaCliError('cli_missing')
    }
    if (signal?.aborted) throw new OrcaCliError('cancelled')
    return new Promise((resolve, reject) => {
      const options = { cwd: dirname(cli), env: cliEnv(cli, env), timeout: timeoutMs, maxBuffer, signal, windowsHide: true }
      const child = execFile(cli, [...args, '--environment', 'local', '--json'], options, (error, stdout) => {
        let reply: { ok?: unknown; result?: unknown; error?: { code?: unknown } } | null = null
        try { reply = JSON.parse(stdout) } catch { /* Not a reply. The text may hold paths, so it goes nowhere. */ }
        if (reply?.ok === true) return resolve(reply.result)
        const code = reply?.error?.code
        if (typeof code === 'string' && /^[a-z0-9_]{1,64}$/.test(code)) {
          return reject(new OrcaCliError(code, UNKNOWN_OUTCOME.has(code)))
        }
        // No process ID means it never started, so nothing can have happened.
        const started = child.pid !== undefined
        const reason = !started ? 'cli_failed' : signal?.aborted ? 'cancelled' : error?.killed ? 'timeout' : 'no_reply'
        reject(new OrcaCliError(reason, started))
      })
      child.stdin?.end()
    })
  }
}
