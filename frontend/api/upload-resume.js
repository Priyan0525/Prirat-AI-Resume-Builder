export const config = {
  api: {
    bodyParser: false
  },
  maxDuration: 60
}

const HEADERS_TO_DROP = new Set([
  'connection',
  'content-length',
  'content-encoding',
  'host',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'accept-encoding'
])

export const UPLOAD_PROXY_TIMEOUT_MS = 45_000

export async function proxyResumeUpload(
  request,
  response,
  { timeoutMs = UPLOAD_PROXY_TIMEOUT_MS, fetchImpl = fetch } = {}
) {
  if (request.method !== 'POST') {
    response.statusCode = 405
    response.setHeader('Allow', 'POST')
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify({ detail: 'Method not allowed.' }))
    return
  }

  const configuredBackendUrl = process.env.RENDER_BACKEND_URL

  if (!configuredBackendUrl) {
    response.statusCode = 503
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify({
      detail: 'RENDER_BACKEND_URL is not configured.'
    }))
    return
  }

  let targetUrl

  try {
    const backendUrl = new URL(configuredBackendUrl)

    if (!['http:', 'https:'].includes(backendUrl.protocol)) {
      throw new Error('Invalid backend protocol.')
    }

    targetUrl = new URL('/upload-resume', backendUrl)
  } catch {
    response.statusCode = 500
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify({
      detail: 'RENDER_BACKEND_URL must be a valid URL.'
    }))
    return
  }

  const headers = new Headers()

  for (const [name, value] of Object.entries(request.headers)) {
    if (HEADERS_TO_DROP.has(name.toLowerCase())) continue

    if (Array.isArray(value)) {
      headers.set(name, value.join(', '))
    } else if (typeof value === 'string') {
      headers.set(name, value)
    }
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const upstream = await fetchImpl(targetUrl, {
      method: 'POST',
      headers,
      body: request,
      duplex: 'half',
      signal: controller.signal
    })

    response.statusCode = upstream.status

    upstream.headers.forEach((value, name) => {
      if (HEADERS_TO_DROP.has(name.toLowerCase())) return
      response.setHeader(name, value)
    })

    response.end(Buffer.from(await upstream.arrayBuffer()))
  } catch (error) {
    if (controller.signal.aborted || error.name === 'AbortError') {
      response.statusCode = 504
      response.setHeader('Content-Type', 'application/json')
      response.end(JSON.stringify({
        detail: 'Resume analysis timed out. Please try again.'
      }))
      return
    }
    console.error('Resume upload proxy failed:', error)
    response.statusCode = 502
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify({
      detail: 'The resume analysis backend could not be reached.'
    }))
  } finally {
    clearTimeout(timeout)
  }
}

export default function handler(request, response) {
  return proxyResumeUpload(request, response)
}
