import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '@core/decorators/public.decorator';
import * as crypto from 'crypto';

@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly safeMethods = ['GET', 'HEAD', 'OPTIONS'];

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    // Safe methods don't need CSRF protection
    if (this.safeMethods.includes(request.method)) {
      return true;
    }

    // Check if route is public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      // For public API routes, validate origin/referer instead
      return this.validateOrigin(request);
    }

    // For authenticated routes, validate CSRF token
    const csrfCookie = request.cookies?.['XSRF-TOKEN'];
    const csrfHeader = request.headers['x-xsrf-token'] || request.headers['x-csrf-token'];

    if (!csrfCookie || !csrfHeader) {
      throw new ForbiddenException('CSRF token missing.');
    }

    if (csrfCookie !== csrfHeader) {
      throw new ForbiddenException('CSRF token mismatch.');
    }

    return true;
  }

  private validateOrigin(request: any): boolean {
    const origin = request.headers['origin'];
    const referer = request.headers['referer'];
    const host = request.headers['host'];

    // In development, allow all origins
    if (process.env.NODE_ENV === 'development') {
      return true;
    }

    const allowedOrigins = (process.env.CORS_ORIGINS || '').split(',').map((o: string) => o.trim());

    if (origin) {
      if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        return true;
      }
    }

    if (referer) {
      try {
        const url = new URL(referer);
        if (allowedOrigins.includes(url.origin) || url.host === host) {
          return true;
        }
      } catch {}
    }

    throw new ForbiddenException('Invalid origin for cross-site request.');
  }
}