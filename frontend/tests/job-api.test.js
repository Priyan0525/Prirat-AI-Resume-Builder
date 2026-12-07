import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getJobsApiUrl, fetchJobListings } from '../src/jobApi.js'

function response(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

test('production backend URL points job requests at Render /jobs', () => {
  assert.equal(
    getJobsApiUrl('https://jobs-api.example.test/'),
    'https://jobs-api.example.test/jobs',
  )
  assert.equal(getJobsApiUrl(''), '/jobs')
})

test('successful retrieval returns real API results unchanged', async () => {
  const listing = {
    id: 'test-listing',
    company: 'Test Company',
    title: 'Test role',
    location: 'India',
  }
  const data = await fetchJobListings({
    fetchImpl: async () => response({
      success: true,
      jobs: [listing],
      source_errors: [],
    }),
    retryDelayMs: 0,
  })

  assert.deepEqual(data.jobs, [listing])
})

test('temporary network failures retry once, then return available jobs', async () => {
  let calls = 0
  const data = await fetchJobListings({
    fetchImpl: async () => {
      calls += 1
      if (calls === 1) throw new TypeError('Network unavailable')
      return response({ success: true, jobs: [], source_errors: [] })
    },
    retryDelayMs: 0,
  })

  assert.equal(calls, 2)
  assert.deepEqual(data.jobs, [])
})

test('all temporary API failures produce an explicit error after bounded retries', async () => {
  let calls = 0
  await assert.rejects(
    fetchJobListings({
      fetchImpl: async () => {
        calls += 1
        return response({ detail: 'Temporary upstream failure.' }, 502)
      },
      retryDelayMs: 0,
    }),
    (error) => error.status === 502 && error.message === 'Temporary upstream failure.',
  )
  assert.equal(calls, 2)
})

test('request timeout aborts and retries only once', async () => {
  let calls = 0
  const fetchImpl = (_url, { signal }) => {
    calls += 1
    return new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => {
        reject(new DOMException('Aborted', 'AbortError'))
      }, { once: true })
    })
  }

  await assert.rejects(
    fetchJobListings({ fetchImpl, timeoutMs: 5, retryDelayMs: 0 }),
    (error) => error.message === 'The job service request timed out.',
  )
  assert.equal(calls, 2)
})

test('concurrent refreshes share one request and a later refresh can run', async () => {
  let calls = 0
  let resolveFirst
  const fetchImpl = () => {
    calls += 1
    return new Promise((resolve) => {
      resolveFirst = resolve
    })
  }

  const first = fetchJobListings({ fetchImpl })
  const duplicate = fetchJobListings({ fetchImpl })
  assert.equal(first, duplicate)

  resolveFirst(response({ success: true, jobs: [], source_errors: [] }))
  await first
  assert.equal(calls, 1)

  await fetchJobListings({
    fetchImpl: async () => {
      calls += 1
      return response({ success: true, jobs: [], source_errors: [] })
    },
  })
  assert.equal(calls, 2)
})

test('a successful empty response stays an empty result, not a network error', async () => {
  const data = await fetchJobListings({
    fetchImpl: async () => response({
      success: true,
      jobs: [],
      total_jobs: 0,
      source_errors: [],
    }),
  })

  assert.equal(data.success, true)
  assert.deepEqual(data.jobs, [])
  assert.deepEqual(data.source_errors, [])
})
