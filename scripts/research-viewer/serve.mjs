import { fetchResearch, viewerConfig, ViewerError } from './supabase.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const host = '127.0.0.1'
const assets = new Map([
  ['/', ['./index.html', 'text/html; charset=utf-8']],
  ['/transport.mjs', ['./transport.mjs', 'text/javascript; charset=utf-8']],
  ['/app.mjs', ['./app.mjs', 'text/javascript; charset=utf-8']],
  ['/recommendation.mjs', ['./recommendation.mjs', 'text/javascript; charset=utf-8']],
  ['/insights.mjs', ['./insights.mjs', 'text/javascript; charset=utf-8']],
  ['/analysis-ui.mjs', ['./analysis-ui.mjs', 'text/javascript; charset=utf-8']],
  ['/analysis-export.mjs', ['./analysis-export.mjs', 'text/javascript; charset=utf-8']],
  ['/figures.mjs', ['./figures.mjs', 'text/javascript; charset=utf-8']],
  ['/route-detail.css', ['./route-detail.css', 'text/css; charset=utf-8']],
  ['/analysis.css', ['./analysis.css', 'text/css; charset=utf-8']],
  ['/route-map.mjs', ['./route-map.mjs', 'text/javascript; charset=utf-8']],
  ['/comparison.mjs', ['./comparison.mjs', 'text/javascript; charset=utf-8']],
  ['/reports.mjs', ['./reports.mjs', 'text/javascript; charset=utf-8']],
  ['/sample.mjs', ['./sample.mjs', 'text/javascript; charset=utf-8']],
  ['/dataset.mjs', ['./dataset.mjs', 'text/javascript; charset=utf-8']],
  ['/summary.mjs', ['./summary.mjs', 'text/javascript; charset=utf-8']],
  ['/style.css', ['./style.css', 'text/css; charset=utf-8']],
  ['/research-csv-schema.mjs', ['../research-csv-schema.mjs', 'text/javascript; charset=utf-8']],
])

const headers = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; connect-src 'self'",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
}

function json(response, status, body) {
  response.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' })
  response.end(JSON.stringify(body))
}

async function snapshot(request, response, config) {
  try {
    const chunks = []
    let size = 0
    for await (const chunk of request) {
      size += chunk.length
      if (size > 8192) return json(response, 413, { message: '入力内容が長すぎます。' })
      chunks.push(chunk)
    }
    let input
    try {
      input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch {
      return json(response, 400, { message: '入力内容を確認してください。' })
    }
    const bundles = await fetchResearch(config, input)
    json(response, 200, { bundles })
  } catch (error) {
    if (error instanceof ViewerError) return json(response, error.status, { message: error.message })
    json(response, 502, { message: '研究データを取得できません。接続先と稼働状態を確認してください。' })
  }
}

export async function startResearchViewer(config) {
  if (config === undefined) config = await viewerConfig()
  const pages = new Map(await Promise.all([...assets].map(async ([route, [file, type]]) => [
    route, { bytes: await readFile(new URL(file, import.meta.url)), type },
  ])))
  const server = createServer((request, response) => {
    const validHost = request.headers.host === host + ':' + server.address().port
    const safeMethod = request.method === 'GET' || request.method === 'HEAD'
    if (validHost && request.url === '/api/connection' && request.method === 'GET') {
      return json(response, 200, { origin: config?.origin ?? null })
    }
    if (validHost && request.url === '/api/snapshot' && request.method === 'POST') {
      if (request.headers.origin !== 'http://' + request.headers.host
        || request.headers['content-type'] !== 'application/json'
        || request.headers['x-research-viewer'] !== '1') {
        return json(response, 403, { message: '閲覧ページから操作してください。' })
      }
      return snapshot(request, response, config)
    }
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
