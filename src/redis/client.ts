import Redis from 'ioredis'

let client: Redis | null = null

export function getRedisClient(): Redis {
  if (client) return client

  client = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: 3,
    lazyConnect: true,
    // If Redis goes down, fail fast — don't hang requests
    connectTimeout: 5000,
    commandTimeout: 1000,
  })

  client.on('connect', () => {
    console.log('[Redis] Connected')
  })

  client.on('error', (err) => {
    console.error('[Redis] Error:', err.message)
  })

  client.on('close', () => {
    console.warn('[Redis] Connection closed')
  })

  return client
}

export async function closeRedisConnection(): Promise<void> {
  if (client) {
    await client.quit()
    client = null
  }
}