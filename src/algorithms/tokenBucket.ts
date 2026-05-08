import { Redis } from 'ioredis'
import { RateLimitConfig, RateLimitResult } from '../types'

// Token bucket also needs atomic execution
// We store: tokens remaining + last refill timestamp
const TOKEN_BUCKET_SCRIPT = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local capacity = tonumber(ARGV[2])
local refill_rate = tonumber(ARGV[3])
local window_ms = tonumber(ARGV[4])

-- Get current state
local data = redis.call('HMGET', key, 'tokens', 'last_refill')
local tokens = tonumber(data[1])
local last_refill = tonumber(data[2])

-- First request ever for this key
if tokens == nil then
  tokens = capacity
  last_refill = now
end

-- Calculate how many tokens to add since last refill
-- refill_rate = tokens per millisecond
local elapsed = now - last_refill
local tokens_to_add = elapsed * refill_rate
tokens = math.min(capacity, tokens + tokens_to_add)
last_refill = now

if tokens >= 1 then
  -- Consume one token
  tokens = tokens - 1
  redis.call('HMSET', key, 'tokens', tokens, 'last_refill', last_refill)
  redis.call('EXPIRE', key, math.ceil(window_ms / 1000) * 2)
  return math.floor(tokens)
end

-- Not enough tokens
redis.call('HMSET', key, 'tokens', tokens, 'last_refill', last_refill)
redis.call('EXPIRE', key, math.ceil(window_ms / 1000) * 2)
return -1
`

export async function tokenBucket(
  redis: Redis,
  identifier: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const { limit, windowMs, keyPrefix = 'rl' } = config

  // Refill rate: how many tokens per millisecond
  // If limit=100 per 60000ms → 100/60000 tokens/ms
  const refillRate = limit / windowMs
  const now = Date.now()
  const key = `${keyPrefix}:token:${identifier}`

  const result = await redis.eval(
    TOKEN_BUCKET_SCRIPT,
    1,
    key,
    String(now),
    String(limit),
    String(refillRate),
    String(windowMs)
  ) as number

  const allowed = result >= 0
  const remaining = allowed ? result : 0
  const resetAt = now + windowMs

  return {
    allowed,
    limit,
    remaining,
    resetAt,
    retryAfter: allowed ? undefined : Math.ceil(1 / refillRate),
  }
}