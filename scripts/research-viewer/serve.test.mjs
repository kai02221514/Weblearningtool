import { request } from 'node:http'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { startResearchViewer } from './serve.mjs'

let origin
let server

beforeEach(async () => {
  const started = await startResearchViewer(null)
  origin = started.url
  server = started.server
})

afterEach(async () => {
  if (server) await new Promise(resolve => server.close(resolve))
})

function read(path, options = {}) {
  return new Promise((resolve, reject) => {
    const connection = request(new URL(path, origin), options, response => {
      response.resume()
      response.on('end', () => resolve(response))
    })
    connection.on('error', reject)
    connection.end()
  })
}

describe('local-only research viewer delivery', () => {
  it('only binds to loopback and applies CSP, no cache and no referrer', async () => {
    expect(server.address().address).toBe('127.0.0.1')
    const result = await read('/')
    expect(result.statusCode).toBe(200)
    expect(result.headers['content-security-policy']).toContain("connect-src 'self'")
    expect(result.headers['content-security-policy']).toContain("frame-ancestors 'none'")
    expect(result.headers['cache-control']).toBe('no-store')
    expect(result.headers['referrer-policy']).toBe('no-referrer')
    for (const asset of ['route-map.mjs', 'recommendation.mjs', 'insights.mjs', 'analysis-ui.mjs',
      'analysis-export.mjs', 'figures.mjs', 'analysis.css', 'route-detail.css']) {
      expect((await read('/' + asset)).statusCode).toBe(200)
    }
    expect((await read('/research-csv-schema.mjs')).statusCode).toBe(200)
  })

  it('restricts static assets to the expected host and refuses uploads', async () => {
    expect((await read('/participants.csv')).statusCode).toBe(404)
    expect((await read('/', { method: 'POST' })).statusCode).toBe(405)
    expect((await read('/', { headers: { Host: 'unexpected.example' } })).statusCode).toBe(400)
  })
})
