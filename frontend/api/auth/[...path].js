const REQUEST_HEADERS_TO_DROP = new Set([
  'connection',
  'content-length',
  'content-encoding',
  'host',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'accept-encoding',
])

const RESPONSE_HEADERS_TO_DROP = new Set([
  'connection',
  'content-length',
  'content-encoding',
  'content-md5',
  'digest',
  'etag',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
])

export default async function handler(request, response) {
  const configuredBackendUrl = process.env.RENDER_BACKEND_URL

  if (!configuredBackendUrl) {
    response.statusCode = 503
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify({ detail: 'RENDER_BACKEND_URL is not configured.' }))
    return
  }

  let backendUrl
  let targetUrl

  try {
    backendUrl = new URL(configuredBackendUrl)
    targetUrl = new URL(request.url || '/', backendUrl)
  } catch {
    response.statusCode = 500
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify({ detail: 'RENDER_BACKEND_URL must be a valid URL.' }))
    return
  }

  if (
    !['http:', 'https:'].includes(backendUrl.protocol)
    || targetUrl.origin !== backendUrl.origin
    || !(
      targetUrl.pathname === '/api/auth'
      || targetUrl.pathname.startsWith('/api/auth/')
    )
  ) {
    response.statusCode = 400
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify({ detail: 'Invalid authentication proxy request.' }))
    return
  }

  const headers = new Headers()
  for (const [name, value] of Object.entries(request.headers)) {
    if (REQUEST_HEADERS_TO_DROP.has(name.toLowerCase())) continue
    if (Array.isArray(value)) {
      headers.set(name, value.join(', '))
    } else if (typeof value === 'string') {
      headers.set(name, value)
    }
  }
  headers.set('accept-encoding', 'identity')

  const method = request.method || 'GET'
  const body = ['GET', 'HEAD'].includes(method)
    ? undefined
    : typeof request.body === 'string'
      ? request.body
      : request.body === undefined
        ? undefined
        : JSON.stringify(request.body)

  try {
    const upstream = await fetch(targetUrl, { method, headers, body })
    response.statusCode = upstream.status

    upstream.headers.forEach((value, name) => {
      if (
        name.toLowerCase() === 'set-cookie'
        || RESPONSE_HEADERS_TO_DROP.has(name.toLowerCase())
      ) {
        return
      }
      response.setHeader(name, value)
    })

    if (
      upstream.headers.has('set-cookie')
      && typeof upstream.headers.getSetCookie !== 'function'
    ) {
      throw new Error('The runtime cannot preserve separate Set-Cookie headers.')
    }
    const setCookies = typeof upstream.headers.getSetCookie === 'function'
      ? upstream.headers.getSetCookie()
      : []
    if (setCookies.length > 0) {
      response.setHeader('Set-Cookie', setCookies)
    }

    response.end(Buffer.from(await upstream.arrayBuffer()))
  } catch (error) {
    console.error('Authentication proxy request failed:', error)
    response.statusCode = 502
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify({ detail: 'The authentication backend could not be reached.' }))
  }
}
