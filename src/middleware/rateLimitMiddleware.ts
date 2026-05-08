import { Request, Response, NextFunction } from 'express'
import { getRedisClient } from '../redis/client'
import { checkRateLimit, buildHeaders } from '../rateLimiter'
import { RateLimitConfig } from '../types'

// Factory function — call this to create a middleware with specific config
export function createRateLimiter(config: RateLimitConfig) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const redis = getRedisClient()

    // Identifier: prefer API key from header, fall back to IP
    // In production you'd also support user ID from JWT
    const identifier =
      (req.headers['x-api-key'] as string) ||
      req.ip ||
      'anonymous'

    try {
      const result = await checkRateLimit(redis, identifier, config)
      const headers = buildHeaders(result)

      // Always set the headers — even on rejection
      // This tells the client their current limit state
      const cleanHeaders = Object.fromEntries(
        Object.entries(headers).filter(([_, v]) => v !== undefined)
      ) as Record<string, string>

      res.set(cleanHeaders)

      if (!result.allowed) {
        res.status(429).json({
          error: 'Too Many Requests',
          message: `Rate limit exceeded. Try again in ${headers['Retry-After']} seconds.`,
          retryAfter: headers['Retry-After'],
        })
        return
      }

      next()
    } catch (err) {
      // IMPORTANT: fail open — if Redis is down, don't block all traffic
      // In high-security contexts you might fail closed instead
      // Know this trade-off and be able to discuss it
      console.error('[RateLimit] Redis error, failing open:', err)
      next()
    }
  }
}