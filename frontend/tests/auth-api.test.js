import assert from 'node:assert/strict'
import { test } from 'node:test'

globalThis.window = {
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
}

const { login, register } = await import('../src/authApi.js')

test('login sends one request and surfaces a 401 without retrying', async (t) => {
  const previousFetch = globalThis.fetch
  let requestCount = 0
  globalThis.fetch = async () => {
    requestCount += 1
    return new Response(JSON.stringify({ detail: 'Incorrect email or password.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  t.after(() => {
    globalThis.fetch = previousFetch
  })

  await assert.rejects(
    login({ email: 'person@example.test', password: 'redacted' }),
    (error) => error.status === 401 && error.message === 'Incorrect email or password.',
  )
  assert.equal(requestCount, 1)
})

test('registration sends one request and surfaces backend validation errors', async (t) => {
  const previousFetch = globalThis.fetch
  let requestCount = 0
  globalThis.fetch = async () => {
    requestCount += 1
    return new Response(JSON.stringify({
      detail: 'Password must contain not contain your email name.',
    }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  t.after(() => {
    globalThis.fetch = previousFetch
  })

  await assert.rejects(
    register({ name: 'Example User', email: 'person@example.test', password: 'redacted' }),
    (error) => error.status === 400
      && error.message === 'Password must contain not contain your email name.',
  )
  assert.equal(requestCount, 1)
})
