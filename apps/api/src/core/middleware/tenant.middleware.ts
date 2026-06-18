import { Injectable, NestMiddleware, BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';

@Injectable()
export class TenantMiddleware implements NestMiddleware {
  private readonly logger = new Logger(TenantMiddleware.name);
  private readonly tenantExemptRoutes = ['/api/v1/auth/', '/api/v1/health', '/api/v1/docs'];

  constructor(private readonly prisma: PrismaService, private readonly redis: RedisService) {}

  async use(req: Request, res: Response, next: NextFunction) {
    if (this.tenantExemptRoutes.some(r => req.path.startsWith(r))) return next();
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) throw new BadRequestException('X-Tenant-ID header required.');
    const tenant = await this.getTenant(tenantId);
    if (!tenant) throw new BadRequestException('Invalid tenant.');
    if (tenant.status === 'SUSPENDED') throw new ForbiddenException('Account suspended.');
    if (tenant.status === 'CANCELLED') throw new ForbiddenException('Account cancelled.');
    (req as any).tenant = tenant;
    next();
  }

  private async getTenant(tenantId: string) {
    const cached = await this.redis.get<any>('tenant:' + tenantId);
    if (cached) return cached;
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true, slug: true, tier: true, status: true } });
    if (tenant) await this.redis.set('tenant:' + tenantId, tenant, 300);
    return tenant;
  }
}
