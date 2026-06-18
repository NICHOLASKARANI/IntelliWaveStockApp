import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  name: process.env.APP_NAME || 'IntelliWaveStockApp',
  url: process.env.APP_URL || 'http://localhost:3000',
  apiUrl: process.env.API_URL || 'http://localhost:4000',
  port: parseInt(process.env.APP_PORT || '4000', 10),
  env: process.env.APP_ENV || 'development',
  debug: process.env.APP_DEBUG === 'true',
  isProduction: process.env.NODE_ENV === 'production',
  isDevelopment: process.env.NODE_ENV !== 'production',
  timezone: process.env.APP_TIMEZONE || 'Africa/Nairobi',
  locale: process.env.APP_LOCALE || 'en',
  fallbackLocale: process.env.APP_FALLBACK_LOCALE || 'en',
}));