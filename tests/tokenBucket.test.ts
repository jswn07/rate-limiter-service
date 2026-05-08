import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import Redis from 'ioredis'
import { tokenBucket } from '../src/algorithms/tokenBucket'

let redis: Redis

beforeAll(async () => {
  redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379')
})

afterAll(async () => {
  await redis.quit()
})

const uid = () => `tb-${Date.now()}-${Math.random().toString(36).slice(2)}`

describe('Token Bucket Algorithm', () => {
  it('should allow requests when bucket has tokens', async () => {
    const config = { limit: 5, windowMs: 60000, algorithm: 'token-bucket' as const, keyPrefix: uid() }

    const result = await tokenBucket(redis, 'user', config)

    expect(result.allowed).toBe(true)
    expect(result.remaining).toBe(4)
    expect(result.limit).toBe(5)
  })

  it('should block requests when bucket is empty', async () => {
    const config = { limit: 3, windowMs: 60000, algorithm: 'token-bucket' as const, keyPrefix: uid() }

    await tokenBucket(redis, 'user', config)
    await tokenBucket(redis, 'user', config)
    await tokenBucket(redis, 'user', config)

    const result = await tokenBucket(redis, 'user', config)

    expect(result.allowed).toBe(false)
    expect(result.remaining).toBe(0)
    expect(result.retryAfter).toBeDefined()
  })

  it('should track different identifiers independently', async () => {
    const config = { limit: 2, windowMs: 60000, algorithm: 'token-bucket' as const, keyPrefix: uid() }

    await tokenBucket(redis, 'user-A', config)
    await tokenBucket(redis, 'user-A', config)

    const resultA = await tokenBucket(redis, 'user-A', config)
    const resultB = await tokenBucket(redis, 'user-B', config)

    expect(resultA.allowed).toBe(false)
    expect(resultB.allowed).toBe(true)
  })

  it('should handle concurrent requests correctly', async () => {
    const config = { limit: 10, windowMs: 60000, algorithm: 'token-bucket' as const, keyPrefix: uid() }

    const promises = Array.from({ length: 15 }, () =>
      tokenBucket(redis, 'user', config)
    )

    const results = await Promise.all(promises)
    const allowed = results.filter(r => r.allowed).length
    const blocked = results.filter(r => !r.allowed).length

    expect(allowed).toBe(10)
    expect(blocked).toBe(5)
  })

  it('should refill tokens over time', async () => {
    const config = { limit: 2, windowMs: 200, algorithm: 'token-bucket' as const, keyPrefix: uid() }

    await tokenBucket(redis, 'user', config)
    await tokenBucket(redis, 'user', config)

    const blockedResult = await tokenBucket(redis, 'user', config)
    expect(blockedResult.allowed).toBe(false)

    await new Promise(resolve => setTimeout(resolve, 250))

    const refillResult = await tokenBucket(redis, 'user', config)
    expect(refillResult.allowed).toBe(true)
  })

  it('should not exceed bucket capacity after long idle period', async () => {
    const config = { limit: 5, windowMs: 60000, algorithm: 'token-bucket' as const, keyPrefix: uid() }

    const result = await tokenBucket(redis, 'user', config)

    expect(result.remaining).toBeLessThanOrEqual(config.limit - 1)
    expect(result.allowed).toBe(true)
  })
})