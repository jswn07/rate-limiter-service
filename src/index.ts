import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { createRateLimiter } from './middleware/rateLimitMiddleware'

const app = express()

app.use(helmet())
app.use(cors())
app.use(express.json())

// --- Different rate limit configs per route ---

// Strict: 10 requests per minute — for auth routes
const authLimiter = createRateLimiter({
  limit: 10,
  windowMs: 60 * 1000,
  algorithm: 'sliding-window',
  keyPrefix: 'auth',
})

// Generous: 100 requests per minute — for general API
const apiLimiter = createRateLimiter({
  limit: 100,
  windowMs: 60 * 1000,
  algorithm: 'token-bucket',
  keyPrefix: 'api',
})

// Fixed window demo
const fixedLimiter = createRateLimiter({
  limit: 5,
  windowMs: 30 * 1000,
  algorithm: 'fixed-window',
  keyPrefix: 'fixed-demo',
})

// --- Routes ---

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

// Demo route: fixed window
app.get('/demo/fixed', fixedLimiter, (req, res) => {
  res.json({
    message: 'Request allowed (fixed window)',
    algorithm: 'fixed-window',
    limit: 5,
    window: '30 seconds',
  })
})

// Demo route: sliding window
app.get('/demo/sliding', authLimiter, (req, res) => {
  res.json({
    message: 'Request allowed (sliding window)',
    algorithm: 'sliding-window',
    limit: 10,
    window: '60 seconds',
  })
})

// Demo route: token bucket
app.get('/demo/token-bucket', apiLimiter, (req, res) => {
  res.json({
    message: 'Request allowed (token bucket)',
    algorithm: 'token-bucket',
    limit: 100,
    window: '60 seconds',
  })
})

const PORT = process.env.PORT || 3000
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})

export default app