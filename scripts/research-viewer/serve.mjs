import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const host = '127.0.0.1'
const assets = new Map([
  ['/', ['./index.html', 'text/html; charset=utf-8']],
  ['/app.mjs', ['./app.mjs', 'text/javascript; charset=utf-8']],
  ['/reports.mjs', ['./reports.mjs', 'text/javascript; charset=utf-8']],
  ['/sample.mjs', ['./sample.mjs', 'text/javascript; charset=utf-8']],
  ['/dataset.mjs', ['./dataset.mjs', 'text/javascript; charset=utf-8']],
  ['/summary.mjs', ['./summary.mjs', 'text/javascript; charset=utf-8']],
  ['/style.css', ['./style.css', 'text/css; charset=utf-8']],
  ['/research-csv-schema.mjs', ['../research-csv-schema.mjs', 'text/javascript; charset=utf-8']],
])

const headers = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; connect-src 'none'",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
}

export async function startResearchViewer() {
  const pages = new Map(await Promise.all([...assets].map(async ([route, [file, type]]) => [
    route, { bytes: await readFile(new URL(file, import.meta.url)), type },
  ])))
  const server = createServer((request, response) => {
    const validHost = request.headers.host === host + ':' + server.address().port
    const safeMethod = request.method === 'GET' || request.method === 'HEAD'
    const page = pages.get(request.url)
    if (!validHost || !safeMethod || !page) {
      response.writeHead(!validHost ? 400 : !safeMethod ? 405 : 404, headers).end()
      return
    }
    response.writeHead(200, { ...headers, 'Content-Type': page.type })
    response.end(request.method === 'HEAD' ? undefined : page.bytes)
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, host, resolve)
  })
  return { server, url: 'http://' + host + ':' + server.address().port + '/' }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const { url } = await startResearchViewer()
    console.log('研究ログ閲覧を開く  ' + url)
    console.log('終了するには Control+C を押してください。')
  } catch {
    console.error('研究ログ閲覧を起動できませんでした。')
    process.exitCode = 1
  }
}
