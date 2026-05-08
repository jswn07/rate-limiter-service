export type Algorithm = 'fixed-window' | 'sliding-window' | 'token-bucket'

export interface RateLimitConfig {
  // Maximum requests allowed
  limit: number
  // Time window in milliseconds
  windowMs: number
  // Which algorithm to use
  algorithm: Algorithm
  // Optional: identifier prefix for Redis key namespacing
  keyPrefix?: string
}

export interface RateLimitResult {
  // Was the request allowed?
  allowed: boolean
  // Total limit
  limit: number
  // Remaining requests in current window
  remaining: number
  // Unix timestamp (ms) when the window resets
  resetAt: number
  // If rejected, how many ms to wait
  retryAfter?: number
}

export interface RateLimitHeaders {
  'X-RateLimit-Limit': string
  'X-RateLimit-Remaining': string
  'X-RateLimit-Reset': string
  'Retry-After'?: string
  // Tell TypeScript: any other string key is also valid
  [key: string]: string | undefined
}