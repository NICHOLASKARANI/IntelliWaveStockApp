import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Reflector } from '@nestjs/core';
import { AUDIT_LOG_KEY } from '../decorators/audit-log.decorator';
import { PrismaService } from '@shared/database/prisma.service';

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const auditMeta = this.reflector.getAllAndOverride<{ action: string; entity?: string }>(
      AUDIT_LOG_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!auditMeta) return next.handle();
    const request = context.switchToHttp().getRequest();
    const { user, tenant, method, url, headers, params, body } = request;
    return next.handle().pipe(
      tap(async () => {
        try {
          await this.prisma.auditLog.create({
            data: {
              tenantId: tenant?.id || user?.tenantId || '',
              userId: user?.id || null,
              action: auditMeta.action,
              entity: auditMeta.entity || 'unknown',
              metadata: { method, url, params, body: this.sanitizeBody(body) },
            },
          });
        } catch {}
      }),
    );
  }

  private sanitizeBody(body: any): any {
    if (!body) return {};
    const sanitized = { ...body };
    delete sanitized.password;
    delete sanitized.passwordHash;
    return sanitized;
  }
}
