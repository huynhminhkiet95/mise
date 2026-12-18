const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5203'
const TOKEN_KEY = 'mise-access-token'
const ROLE_KEY = 'mise-user-role'

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message)
    this.name = 'ApiError'
  }
}

export function getAccessToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setAccessToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(ROLE_KEY)
  }
}

export function getUserRole() {
  return localStorage.getItem(ROLE_KEY)
}

export function setUserRole(role: string) {
  localStorage.setItem(ROLE_KEY, role)
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  authenticated = true,
): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const token = authenticated ? getAccessToken() : null
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers })
  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const problem = await response.json() as { detail?: string; title?: string }
      message = problem.detail || problem.title || message
    } catch {
      // Use the HTTP status message when the server does not return ProblemDetails.
    }
    throw new ApiError(message, response.status)
  }
  if (response.status === 204) return undefined as T
  return await response.json() as T
}

export function apiUrl(path: string) {
  return `${API_BASE_URL}${path}`
}
