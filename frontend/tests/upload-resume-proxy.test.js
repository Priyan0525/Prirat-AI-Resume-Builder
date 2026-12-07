import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { test } from 'node:test'

import { proxyResumeUpload } from '../api/upload-resume.js'

function createResponse() {
  return {
    headers: {},
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    end(body) {
      this.body = Buffer.isBuffer(body) ? body : Buffer.from(body ?? '')
    }
  }
}

function createRequest(body, boundary) {
  const request = Readable.from([Buffer.from(body)])
  request.method = 'POST'
  request.url = '/api/upload-resume'
  request.headers = {
    host: 'frontend.example',
    'content-type': `multipart/form-data; boundary=${boundary}`,
    'content-length': String(Buffer.byteLength(body))
  }
  return request
}

test('upload proxy preserves the multipart boundary and raw form body', async (t) => {
  let receivedBody = ''
  let receivedContentType
  const server = createServer((request, response) => {
    receivedContentType = request.headers['content-type']
    const chunks = []
    request.on('data', (chunk) => chunks.push(chunk))
    request.on('end', () => {
      receivedBody = Buffer.concat(chunks).toString()
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({
        success: true,
        analysis: { ats_score: 81 }
      }))
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  }))

  const previousBackendUrl = process.env.RENDER_BACKEND_URL
  process.env.RENDER_BACKEND_URL =
    `http://127.0.0.1:${server.address().port}`

  const boundary = '----ats-test-boundary'
  const body = [
    `--${boundary}`,
    'Content-Disposition: form-data; name="file"; filename="resume.pdf"',
    'Content-Type: application/pdf',
    '',
    '%PDF-1.7 test',
    `--${boundary}`,
    'Content-Disposition: form-data; name="job_description"',
    '',
    'Build reliable services.',
    `--${boundary}--`,
    ''
  ].join('\r\n')
  const response = createResponse()

  try {
    await proxyResumeUpload(
      createRequest(body, boundary),
      response
    )
  } finally {
    if (previousBackendUrl === undefined) {
      delete process.env.RENDER_BACKEND_URL
    } else {
      process.env.RENDER_BACKEND_URL = previousBackendUrl
    }
  }

  assert.equal(response.statusCode, 200)
  assert.equal(
    receivedContentType,
    `multipart/form-data; boundary=${boundary}`
  )
  assert.equal(receivedBody, body)
  assert.deepEqual(JSON.parse(response.body.toString()), {
    success: true,
    analysis: { ats_score: 81 }
  })
})

test('upload proxy returns a gateway timeout when the backend exceeds its deadline', async () => {
  const previousBackendUrl = process.env.RENDER_BACKEND_URL
  process.env.RENDER_BACKEND_URL = 'https://backend.example.test'
  const response = createResponse()
  const request = createRequest('', 'unused-boundary')

  try {
    await proxyResumeUpload(request, response, {
      timeoutMs: 5,
      fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'))
        }, { once: true })
      })
    })
  } finally {
    if (previousBackendUrl === undefined) {
      delete process.env.RENDER_BACKEND_URL
    } else {
      process.env.RENDER_BACKEND_URL = previousBackendUrl
    }
  }

  assert.equal(response.statusCode, 504)
  assert.deepEqual(JSON.parse(response.body.toString()), {
    detail: 'Resume analysis timed out. Please try again.'
  })
})
