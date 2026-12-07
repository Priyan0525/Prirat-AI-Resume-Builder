const API_BASE_URL = (import.meta.env?.VITE_BACKEND_URL || '').replace(/\/$/, '')
const REQUEST_TIMEOUT_MS = 25000
const MAX_ATTEMPTS = 2
const RETRY_DELAY_MS = 500
const MAX_RETRY_AFTER_MS = 3000

let inFlightRequest = null

export class JobListingsError extends Error {
  constructor(message, status = 0, retryable = false, retryAfterMs = null) {
    super(message)
    this.name = 'JobListingsError'
    this.status = status
    this.retryable = retryable
    this.retryAfterMs = retryAfterMs
  }
}

export function getJobsApiUrl(baseUrl = API_BASE_URL) {
  return `${baseUrl.replace(/\/$/, '')}/jobs`
}

function retryAfterMilliseconds(response) {
  const value = response.headers?.get('Retry-After')
  if (!value) return null

  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000

  const timestamp = Date.parse(value)
  return Number.isNaN(timestamp) ? null : Math.max(0, timestamp - Date.now())
}

async function requestJobs({ fetchImpl, timeoutMs, url }) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    })

    if (!response.ok) {
      let payload = null
      try {
        payload = await response.json()
      } catch {
        // The HTTP status remains useful when the server response is not JSON.
      }

      const retryable = response.status === 429 || response.status >= 500
      throw new JobListingsError(
        typeof payload?.detail === 'string'
          ? payload.detail
          : `Job service returned HTTP ${response.status}.`,
        response.status,
        retryable,
        retryAfterMilliseconds(response),
      )
    }

    let data
    try {
      data = await response.json()
    } catch {
      throw new JobListingsError(
        'The job service returned an unreadable response.',
        response.status,
        true,
      )
    }

    if (data?.success !== true || !Array.isArray(data.jobs)) {
      throw new JobListingsError(
        'Unexpected response received from the job API.',
        response.status,
      )
    }

    return data
  } catch (error) {
    if (error instanceof JobListingsError) throw error
    if (error.name === 'AbortError') {
      throw new JobListingsError('The job service request timed out.', 0, true)
    }
    throw new JobListingsError(
      'Unable to connect to the job service. Check the backend connection.',
      0,
      true,
    )
  } finally {
    clearTimeout(timeout)
  }
}

async function requestJobsWithRetry({
  fetchImpl = globalThis.fetch,
  timeoutMs = REQUEST_TIMEOUT_MS,
  retryDelayMs = RETRY_DELAY_MS,
  url = getJobsApiUrl(),
} = {}) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    try {
      return await requestJobs({ fetchImpl, timeoutMs, url })
    } catch (error) {
      if (!(error instanceof JobListingsError) || !error.retryable || attempt === MAX_ATTEMPTS - 1) {
        throw error
      }

      const delay = error.retryAfterMs ?? retryDelayMs * (2 ** attempt)
      if (delay > MAX_RETRY_AFTER_MS) throw error
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }

  throw new JobListingsError('Unable to retrieve job listings.')
}

export function fetchJobListings(options) {
  if (inFlightRequest) return inFlightRequest

  const request = requestJobsWithRetry(options)
  let sharedRequest
  sharedRequest = request.finally(() => {
    if (inFlightRequest === sharedRequest) inFlightRequest = null
  })
  inFlightRequest = sharedRequest
  return sharedRequest
}
