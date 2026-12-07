import assert from 'node:assert/strict'
import { File } from 'node:buffer'
import { test } from 'node:test'

import {
  ATS_API_URL,
  uploadResumeForAnalysis
} from '../src/atsApi.js'

function sampleFile() {
  return new File(['%PDF-1.7 test'], 'resume.pdf', {
    type: 'application/pdf'
  })
}

test('upload sends the backend multipart field names and reads analysis JSON', async () => {
  let requestUrl
  let requestOptions

  const result = await uploadResumeForAnalysis(
    sampleFile(),
    'Build reliable services.',
    'Backend Developer',
    {
      fetchImpl: async (url, options) => {
        requestUrl = url
        requestOptions = options
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            analysis: {
              ats_score: 78,
              matched_keywords: ['Python'],
              missing_keywords: ['PostgreSQL'],
              ai_analysis: { strengths: ['Built APIs'] }
            }
          })
        }
      }
    }
  )

  assert.equal(requestUrl, ATS_API_URL)
  assert.equal(requestOptions.method, 'POST')
  assert.ok(requestOptions.body instanceof FormData)
  assert.equal(requestOptions.body.get('file').name, 'resume.pdf')
  assert.equal(
    requestOptions.body.get('job_description'),
    'Job Title: Backend Developer\n\nBuild reliable services.'
  )
  assert.equal(requestOptions.body.has('resume'), false)
  assert.equal(result.analysis.ats_score, 78)
  assert.deepEqual(result.analysis.ai_analysis.strengths, ['Built APIs'])
})

test('upload returns backend validation details for HTTP errors', async () => {
  await assert.rejects(
    uploadResumeForAnalysis(sampleFile(), 'Description', '', {
      fetchImpl: async () => ({
        ok: false,
        status: 400,
        json: async () => ({ detail: 'Please provide a valid PDF.' })
      })
    }),
    /Please provide a valid PDF/
  )
})

test('upload reports invalid JSON and unexpected successful response shapes', async () => {
  await assert.rejects(
    uploadResumeForAnalysis(sampleFile(), 'Description', '', {
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => { throw new SyntaxError('invalid JSON') }
      })
    }),
    /returned an invalid response/
  )

  await assert.rejects(
    uploadResumeForAnalysis(sampleFile(), 'Description', '', {
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ success: true })
      })
    }),
    /Analysis data was not returned/
  )
})

test('upload reports network failures and aborts a request at its deadline', async () => {
  await assert.rejects(
    uploadResumeForAnalysis(sampleFile(), 'Description', '', {
      fetchImpl: async () => { throw new TypeError('network failure') }
    }),
    /Could not connect/
  )

  await assert.rejects(
    uploadResumeForAnalysis(sampleFile(), 'Description', '', {
      timeoutMs: 5,
      fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'))
        }, { once: true })
      })
    }),
    /timed out/
  )
})
