// Serves the panel as Orca does, with the simulated bridge in front of it.
//   node dev/serve.mjs        then open the printed address
//   ?scene=question&theme=light&lang=en&delay=800   (scenes: dev/sample.ts)
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { stripTypeScriptTypes } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = new URL('..', import.meta.url)
const types = { html: 'text/html', css: 'text/css', ts: 'text/javascript' }

export async function serve(port = 0) {
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost')
    const ending = pathname.split('.').pop()
    if (!/^\/(panel|dev)\/[\w./-]+$/.test(pathname) || !types[ending]) return response.writeHead(404).end()
    try {
      let body = await readFile(new URL('.' + pathname, root), 'utf8')
      if (ending === 'ts') body = stripTypeScriptTypes(body)
      if (ending === 'html') body = body.replace('<script type="module"', '<script type="module" src="/dev/bridge.ts"></script>\n$&')
      response.writeHead(200, { 'content-type': types[ending] + '; charset=utf-8', 'cache-control': 'no-store' }).end(body)
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise((done) => server.listen(port, '127.0.0.1', done))
  return { server, url: `http://127.0.0.1:${server.address().port}/panel/index.html` }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await serve(4173)).url)
