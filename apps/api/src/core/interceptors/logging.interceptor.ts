import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const { method, url, headers } = request;
    const tenantId = headers['x-tenant-id'] || 'no-tenant';
    const userId = request.user?.id || 'anonymous';
    const requestId = headers['x-request-id'] || 'no-request-id';
    const startTime = Date.now();

    this.logger.log(
      `[${requestId}] ${method} ${url} - Tenant: ${tenantId} - User: ${userId}`,
    );

    return next.handle().pipe(
      tap({
        next: () => {
          const responseTime = Date.now() - startTime;
          this.logger.log(
            `[${requestId}] ${method} ${url} - ${responseTime}ms - SUCCESS`,
          );
        },
        error: (error) => {
          const responseTime = Date.now() - startTime;
          this.logger.error(
            `[${requestId}] ${method} ${url} - ${responseTime}ms - ERROR: ${error.message}`,
          );
        },
      }),
    );
  }
}