import { registerAs } from '@nestjs/config';

export default registerAs('redis', () => ({
  url: process.env.REDIS_URL || 'redis://localhost:6379',
  password: process.env.REDIS_PASSWORD || '',
  tls: process.env.REDIS_TLS === 'true',
  db: parseInt(process.env.REDIS_DB || '0', 10),
  keyPrefix: process.env.REDIS_KEY_PREFIX || 'intelliwave:',
  retryStrategy: {
    maxAttempts: parseInt(process.env.REDIS_RETRY_MAX_ATTEMPTS || '10', 10),
    delay: parseInt(process.env.REDIS_RETRY_DELAY || '3000', 10),
  },
}));