import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RedisService } from '@shared/cache/redis.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();

    // Get rate limit metadata from decorator or use defaults
    const rateLimit = this.reflector.get<{ ttl: number; limit: number }>(
      'rateLimit',
      context.getHandler(),
    ) || {
      ttl: this.configService.get<number>('security.rateLimit.ttl', 60),
      limit: this.configService.get<number>('security.rateLimit.max', 100),
    };

    // Build rate limit key
    const userId = request.user?.id || 'anonymous';
    const tenantId = request.tenant?.id || request.headers['x-tenant-id'] || 'unknown';
    const ip = request.ip || request.connection?.remoteAddress || 'unknown';
    const route = request.route?.path || request.url;

    const key = `ratelimit:${tenantId}:${userId}:${ip}:${route}`;

    // Get current count
    const current = await this.redis.get<number>(key) || 0;

    if (current >= rateLimit.limit) {
      const retryAfter = await this.redis.ttl(key);

      response.setHeader('Retry-After', retryAfter > 0 ? retryAfter : 60);
      response.setHeader('X-RateLimit-Limit', rateLimit.limit);
      response.setHeader('X-RateLimit-Remaining', 0);
      response.setHeader('X-RateLimit-Reset', Math.floor(Date.now() / 1000) + retryAfter);

      this.logger.warn(
        `Rate limit exceeded: ${key} - ${current}/${rateLimit.limit}`,
      );

      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many requests. Please try again later.',
          retryAfter: retryAfter > 0 ? retryAfter : 60,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Increment counter
    if (current === 0) {
      await this.redis.set(key, 1, rateLimit.ttl);
    } else {
      await this.redis.incr(key);
    }

    // Set rate limit headers
    response.setHeader('X-RateLimit-Limit', rateLimit.limit);
    response.setHeader('X-RateLimit-Remaining', rateLimit.limit - current - 1);
    response.setHeader('X-RateLimit-Reset', Math.floor(Date.now() / 1000) + rateLimit.ttl);

    return true;
  }
}