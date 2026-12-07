const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '')
const REQUEST_TIMEOUT_MS = 10000
let currentUserRequest

export class AuthApiError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'AuthApiError'
    this.status = status
  }
}

function csrfToken() {
  const entry = document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith('csrf_token='))

  return entry ? decodeURIComponent(entry.slice('csrf_token='.length)) : ''
}

function errorMessage(detail, fallback) {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map((item) => item.msg || 'Invalid input').join(' ')
  }
  return fallback
}

async function request(path, options = {}) {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(`${API_BASE_URL}/api/auth${path}`, {
      ...options,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    })

    let data = null
    try {
      data = await response.json()
    } catch {
      if (response.ok) {
        throw new AuthApiError('The authentication service returned an invalid response.', response.status)
      }
    }

    if (!response.ok) {
      throw new AuthApiError(
        errorMessage(data?.detail, `Authentication request failed (${response.status}).`),
        response.status
      )
    }

    return data
  } catch (error) {
    if (error instanceof AuthApiError) throw error
    if (error.name === 'AbortError') {
      throw new AuthApiError('The authentication service took too long to respond. Please try again.')
    }
    throw new AuthApiError('Unable to connect to the authentication service. Check that the backend is running.')
  } finally {
    window.clearTimeout(timeout)
  }
}

export function login(credentials) {
  return request('/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })
}

export function register(details) {
  return request('/register', {
    method: 'POST',
    body: JSON.stringify(details),
  })
}

async function resolveCurrentUser() {
  try {
    const response = await request('/me')
    return response.user
  } catch (error) {
    if (!(error instanceof AuthApiError) || error.status !== 401) throw error
  }

  try {
    await request('/refresh', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken() },
    })
  } catch (error) {
    if (error instanceof AuthApiError && error.status === 401) return null
    throw error
  }

  const response = await request('/me')
  return response.user
}

export function currentUser() {
  if (!csrfToken()) return Promise.resolve(null)
  if (!currentUserRequest) {
    currentUserRequest = resolveCurrentUser().finally(() => {
      currentUserRequest = null
    })
  }
  return currentUserRequest
}

export function logout() {
  return request('/logout', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken() },
  })
}
