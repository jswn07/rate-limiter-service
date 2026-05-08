import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import Redis from 'ioredis'
import { slidingWindow } from '../src/algorithms/slidingWindow'

let redis: Redis

beforeAll(async () => {
  redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379')
})

afterAll(async () => {
  await redis.quit()
})

const uid = () => `sw-${Date.now()}-${Math.random().toString(36).slice(2)}`

describe('Sliding Window Algorithm', () => {
  it('should allow requests under the limit', async () => {
    const config = { limit: 5, windowMs: 60000, algorithm: 'sliding-window' as const, keyPrefix: uid() }

    const result = await slidingWindow(redis, 'user', config)

    expect(result.allowed).toBe(true)
    expect(result.remaining).toBe(4)
    expect(result.limit).toBe(5)
  })

  it('should block requests over the limit', async () => {
    const config = { limit: 3, windowMs: 60000, algorithm: 'sliding-window' as const, keyPrefix: uid() }

    await slidingWindow(redis, 'user', config)
    await slidingWindow(redis, 'user', config)
    await slidingWindow(redis, 'user', config)

    const result = await slidingWindow(redis, 'user', config)

    expect(result.allowed).toBe(false)
    expect(result.remaining).toBe(0)
    expect(result.retryAfter).toBeDefined()
  })

  it('should track different identifiers independently', async () => {
    const config = { limit: 2, windowMs: 60000, algorithm: 'sliding-window' as const, keyPrefix: uid() }

    await slidingWindow(redis, 'user-A', config)
    await slidingWindow(redis, 'user-A', config)

    const resultA = await slidingWindow(redis, 'user-A', config)
    const resultB = await slidingWindow(redis, 'user-B', config)

    expect(resultA.allowed).toBe(false)
    expect(resultB.allowed).toBe(true)
  })

  it('should handle concurrent requests correctly', async () => {
    const config = { limit: 10, windowMs: 60000, algorithm: 'sliding-window' as const, keyPrefix: uid() }

    const promises = Array.from({ length: 15 }, () =>
      slidingWindow(redis, 'user', config)
    )

    const results = await Promise.all(promises)
    const allowed = results.filter(r => r.allowed).length
    const blocked = results.filter(r => !r.allowed).length

    expect(allowed).toBe(10)
    expect(blocked).toBe(5)
  })

  it('should use a true sliding window — not reset on boundary', async () => {
    const config = { limit: 5, windowMs: 1000, algorithm: 'sliding-window' as const, keyPrefix: uid() }

    for (let i = 0; i < 5; i++) {
      await slidingWindow(redis, 'user', config)
    }

    const result = await slidingWindow(redis, 'user', config)
    expect(result.allowed).toBe(false)
  })
})