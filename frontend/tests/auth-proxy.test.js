import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { gzipSync } from 'node:zlib'
import { test } from 'node:test'

const { default: handler } = await import(
  new URL('../api/auth/[...path].js', import.meta.url)
)

function createResponse() {
  return {
    headers: {},
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    end(body) {
      this.body = Buffer.isBuffer(body) ? body : Buffer.from(body ?? '')
    },
  }
}

async function startBackend(respond) {
  const server = createServer(respond)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    }),
  }
}

async function invokeProxy(origin, overrides = {}) {
  const previousBackendUrl = process.env.RENDER_BACKEND_URL
  process.env.RENDER_BACKEND_URL = origin

  const response = createResponse()
  try {
    await handler({
      method: 'POST',
      url: '/api/auth/login',
      headers: {
        host: 'frontend.example',
        'accept-encoding': 'gzip, br',
        'content-encoding': 'gzip',
        'content-length': '999',
        'content-type': 'application/json',
        cookie: 'csrf_token=redacted',
        'x-csrf-token': 'redacted',
      },
      body: { email: 'person@example.test', password: 'redacted' },
      ...overrides,
    }, response)
  } finally {
    if (previousBackendUrl === undefined) {
      delete process.env.RENDER_BACKEND_URL
    } else {
      process.env.RENDER_BACKEND_URL = previousBackendUrl
    }
  }
  return response
}

test('proxy decodes compressed responses, drops stale headers, and preserves every cookie', async (t) => {
  let receivedAcceptEncoding
  const backend = await startBackend((request, response) => {
    receivedAcceptEncoding = request.headers['accept-encoding']
    const body = gzipSync(Buffer.from(JSON.stringify({ success: true })))
    response.writeHead(200, {
      'content-type': 'application/json',
      'content-encoding': 'gzip',
      'content-length': String(body.length),
      'content-md5': 'stale-digest',
      etag: '"compressed-response"',
      'set-cookie': [
        'access_token=redacted; Path=/; HttpOnly; Secure; SameSite=Lax',
        'csrf_token=redacted; Path=/; Secure; SameSite=Lax',
      ],
    })
    response.end(body)
  })
  t.after(() => backend.close())

  const response = await invokeProxy(backend.origin)

  assert.equal(response.statusCode, 200)
  assert.deepEqual(JSON.parse(response.body.toString()), { success: true })
  assert.equal(response.headers['content-type'], 'application/json')
  assert.equal(response.headers['content-encoding'], undefined)
  assert.equal(response.headers['content-length'], undefined)
  assert.equal(response.headers['content-md5'], undefined)
  assert.equal(response.headers.etag, undefined)
  assert.deepEqual(response.headers['set-cookie'], [
    'access_token=redacted; Path=/; HttpOnly; Secure; SameSite=Lax',
    'csrf_token=redacted; Path=/; Secure; SameSite=Lax',
  ])
  assert.equal(receivedAcceptEncoding, 'identity')
})

test('proxy preserves a compressed authentication error status and body', async (t) => {
  const backend = await startBackend((_request, response) => {
    const body = gzipSync(Buffer.from(JSON.stringify({ detail: 'Incorrect email or password.' })))
    response.writeHead(401, {
      'content-type': 'application/json',
      'content-encoding': 'gzip',
      'content-length': String(body.length),
    })
    response.end(body)
  })
  t.after(() => backend.close())

  const response = await invokeProxy(backend.origin)

  assert.equal(response.statusCode, 401)
  assert.deepEqual(JSON.parse(response.body.toString()), {
    detail: 'Incorrect email or password.',
  })
  assert.equal(response.headers['content-encoding'], undefined)
  assert.equal(response.headers['content-length'], undefined)
})

test('proxy reports missing backend configuration as a service error', async () => {
  const previousBackendUrl = process.env.RENDER_BACKEND_URL
  delete process.env.RENDER_BACKEND_URL
  const response = createResponse()

  try {
    await handler({ method: 'GET', url: '/api/auth/me', headers: {} }, response)
  } finally {
    if (previousBackendUrl !== undefined) {
      process.env.RENDER_BACKEND_URL = previousBackendUrl
    }
  }

  assert.equal(response.statusCode, 503)
  assert.deepEqual(JSON.parse(response.body.toString()), {
    detail: 'RENDER_BACKEND_URL is not configured.',
  })
})
