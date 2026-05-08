import { Redis } from 'ioredis'
import { fixedWindow } from './algorithms/fixedWindow'
import { slidingWindow } from './algorithms/slidingWindow'
import { tokenBucket } from './algorithms/tokenBucket'
import { RateLimitConfig, RateLimitResult, RateLimitHeaders } from './types'

export async function checkRateLimit(
  redis: Redis,
  identifier: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  switch (config.algorithm) {
    case 'fixed-window':
      return fixedWindow(redis, identifier, config)
    case 'sliding-window':
      return slidingWindow(redis, identifier, config)
    case 'token-bucket':
      return tokenBucket(redis, identifier, config)
    default:
      throw new Error(`Unknown algorithm: ${config.algorithm}`)
  }
}

// Build standard HTTP headers from result
export function buildHeaders(result: RateLimitResult): RateLimitHeaders {
  const headers: RateLimitHeaders = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)), // Unix seconds
  }

  if (result.retryAfter !== undefined) {
    headers['Retry-After'] = String(Math.ceil(result.retryAfter / 1000))
  }

  return headers
}