import {
  Injectable,
  CanActivate,
  ExecutionContext,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const tenantId = request.headers['x-tenant-id'] || request.user?.tenantId;

    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required in X-Tenant-ID header.');
    }

    // Verify tenant exists and is active
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, status: true, slug: true },
    });

    if (!tenant) {
      throw new BadRequestException('Invalid tenant.');
    }

    if (tenant.status === 'SUSPENDED' || tenant.status === 'CANCELLED') {
      throw new ForbiddenException('Tenant account is suspended or cancelled.');
    }

    if (tenant.status === 'EXPIRED') {
      throw new ForbiddenException('Tenant subscription has expired.');
    }

    // Attach tenant to request for downstream use
    request.tenant = tenant;

    return true;
  }
}