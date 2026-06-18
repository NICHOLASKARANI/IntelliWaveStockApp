import { registerAs } from '@nestjs/config';

export default registerAs('security', () => ({
  encryption: {
    key: process.env.ENCRYPTION_KEY || 'change-me-32-byte-key-here!!',
    iv: process.env.ENCRYPTION_IV || 'change-16-byte!!',
  },
  cors: {
    origins: (process.env.CORS_ORIGINS || 'http://localhost:3000').split(','),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Tenant-ID',
      'X-Request-ID',
      'X-Correlation-ID',
    ],
    credentials: true,
  },
  rateLimit: {
    ttl: parseInt(process.env.RATE_LIMIT_TTL || '60', 10),
    max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
  },
  waf: {
    enabled: process.env.WAF_ENABLED === 'true',
  },
  audit: {
    enabled: process.env.AUDIT_LOG_ENABLED === 'true',
  },
  password: {
    minLength: parseInt(process.env.PASSWORD_MIN_LENGTH || '8', 10),
    requireUppercase: process.env.PASSWORD_REQUIRE_UPPERCASE !== 'false',
    requireLowercase: process.env.PASSWORD_REQUIRE_LOWERCASE !== 'false',
    requireNumbers: process.env.PASSWORD_REQUIRE_NUMBERS !== 'false',
    requireSpecialChars: process.env.PASSWORD_REQUIRE_SPECIAL !== 'false',
  },
  session: {
    maxConcurrent: parseInt(process.env.MAX_CONCURRENT_SESSIONS || '5', 10),
  },
  lockout: {
    maxAttempts: parseInt(process.env.MAX_FAILED_LOGIN_ATTEMPTS || '5', 10),
    duration: parseInt(process.env.LOCKOUT_DURATION_MINUTES || '15', 10),
  },
}));