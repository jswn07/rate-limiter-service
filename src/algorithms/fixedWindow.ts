import { Redis } from 'ioredis'
import { RateLimitConfig, RateLimitResult } from '../types'

export async function fixedWindow(
  redis: Redis,
  identifier: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const { limit, windowMs, keyPrefix = 'rl' } = config

  // Window bucket: changes every windowMs milliseconds
  // All requests in the same bucket share the same counter
  const windowId = Math.floor(Date.now() / windowMs)
  const key = `${keyPrefix}:fixed:${identifier}:${windowId}`

  const windowSeconds = Math.ceil(windowMs / 1000)

  // INCR is atomic in Redis — no race condition here
  const count = await redis.incr(key)

  // Only set expiry on first request — avoids resetting TTL on every request
  if (count === 1) {
    await redis.expire(key, windowSeconds)
  }

  // When does this window end?
  const resetAt = (windowId + 1) * windowMs

  const allowed = count <= limit
  const remaining = Math.max(0, limit - count)

  return {
    allowed,
    limit,
    remaining,
    resetAt,
    retryAfter: allowed ? undefined : resetAt - Date.now(),
  }
}