import { Injectable, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private redis: Redis | null = null;
  private readonly defaultTTL = 3600;

  constructor(private readonly configService: ConfigService) {
    try {
      const redisUrl = this.configService.get<string>('REDIS_URL', 'redis://localhost:6379');
      
      this.redis = new Redis(redisUrl, {
        lazyConnect: true,
        connectTimeout: 2000,
        maxRetriesPerRequest: 1,
        retryStrategy: () => null, // Don't retry
        enableOfflineQueue: false,
      });

      this.redis.on('error', () => {
        // Silently ignore - Redis is optional
      });
    } catch {
      this.redis = null;
    }
  }

  async get<T = any>(key: string): Promise<T | null> {
    if (!this.redis) return null;
    try {
      const value = await this.redis.get(key);
      return value ? JSON.parse(value) : null;
    } catch {
      return null;
    }
  }

  async set(key: string, value: any, ttl?: number): Promise<boolean> {
    if (!this.redis) return false;
    try {
      const serialized = JSON.stringify(value);
      if (ttl) {
        await this.redis.setex(key, ttl, serialized);
      } else {
        await this.redis.setex(key, this.defaultTTL, serialized);
      }
      return true;
    } catch {
      return false;
    }
  }

  async del(key: string): Promise<boolean> {
    if (!this.redis) return false;
    try { await this.redis.del(key); return true; } catch { return false; }
  }

  async delByPattern(pattern: string): Promise<boolean> {
    if (!this.redis) return false;
    try {
      const keys = await this.redis.keys(pattern);
      if (keys.length > 0) await this.redis.del(...keys);
      return true;
    } catch { return false; }
  }

  async exists(key: string): Promise<boolean> {
    if (!this.redis) return false;
    try { return (await this.redis.exists(key)) === 1; } catch { return false; }
  }

  async expire(key: string, ttl: number): Promise<boolean> {
    if (!this.redis) return false;
    try { await this.redis.expire(key, ttl); return true; } catch { return false; }
  }

  async ttl(key: string): Promise<number> {
    if (!this.redis) return -2;
    try { return await this.redis.ttl(key); } catch { return -2; }
  }

  async incr(key: string): Promise<number> {
    if (!this.redis) return 0;
    try { return await this.redis.incr(key); } catch { return 0; }
  }

  async incrBy(key: string, increment: number): Promise<number> {
    if (!this.redis) return 0;
    try { return await this.redis.incrby(key, increment); } catch { return 0; }
  }

  async decr(key: string): Promise<number> {
    if (!this.redis) return 0;
    try { return await this.redis.decr(key); } catch { return 0; }
  }

  getClient(): Redis | null {
    return this.redis;
  }

  async getOrSet<T>(key: string, factory: () => Promise<T>, ttl?: number): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;
    const value = await factory();
    await this.set(key, value, ttl);
    return value;
  }

  generateKey(prefix: string, ...parts: string[]): string {
    return [prefix, ...parts].join(':');
  }

  async onModuleDestroy() {
    if (this.redis) {
      try { await this.redis.quit(); } catch {}
    }
  }
}
