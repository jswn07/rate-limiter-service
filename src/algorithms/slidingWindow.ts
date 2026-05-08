import { Redis } from 'ioredis'
import { RateLimitConfig, RateLimitResult } from '../types'

// This Lua script runs atomically in Redis
// No other command can execute between these operations
// This is how we eliminate the race condition
const SLIDING_WINDOW_SCRIPT = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window_start = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local window_seconds = tonumber(ARGV[4])

redis.call('ZREMRANGEBYSCORE', key, 0, window_start)

local count = redis.call('ZCARD', key)

if count < limit then
  -- Combine TIME microseconds with an auto-incrementing sequence
  -- Sequence guarantees uniqueness even for same-microsecond requests
  local time = redis.call('TIME')
  local seq = redis.call('INCR', key .. ':_seq')
  local unique_member = time[1] .. time[2] .. ':' .. seq
  redis.call('ZADD', key, now, unique_member)
  redis.call('EXPIRE', key, window_seconds)
  redis.call('EXPIRE', key .. ':_seq', window_seconds)
  return limit - count - 1
end

return -1
`

export async function slidingWindow(
  redis: Redis,
  identifier: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const { limit, windowMs, keyPrefix = 'rl' } = config

  const now = Date.now()
  const windowStart = now - windowMs
  const windowSeconds = Math.ceil(windowMs / 1000)
  const key = `${keyPrefix}:sliding:${identifier}`

  const result = await redis.eval(
    SLIDING_WINDOW_SCRIPT,
    1,           // number of keys
    key,         // KEYS[1]
    String(now),          // ARGV[1]
    String(windowStart),  // ARGV[2]
    String(limit),        // ARGV[3]
    String(windowSeconds) // ARGV[4]
  ) as number

  const allowed = result >= 0
  const remaining = allowed ? result : 0

  // Reset is approximately one window from now for sliding
  const resetAt = now + windowMs

  return {
    allowed,
    limit,
    remaining,
    resetAt,
    retryAfter: allowed ? undefined : windowMs,
  }
}