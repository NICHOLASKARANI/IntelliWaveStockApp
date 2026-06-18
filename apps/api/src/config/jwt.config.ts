import { registerAs } from '@nestjs/config';

export default registerAs('jwt', () => ({
  access: {
    secret: process.env.JWT_ACCESS_SECRET || 'change-me-in-production',
    expiresIn: process.env.JWT_ACCESS_EXPIRATION || '15m',
  },
  refresh: {
    secret: process.env.JWT_REFRESH_SECRET || 'change-me-refresh-in-production',
    expiresIn: process.env.JWT_REFRESH_EXPIRATION || '7d',
  },
  issuer: process.env.JWT_ISSUER || 'intelliwave',
  audience: process.env.JWT_AUDIENCE || 'intelliwave-api',
}));