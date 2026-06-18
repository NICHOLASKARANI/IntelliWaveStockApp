import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';

@Injectable()
export class HrmService {
  private readonly logger = new Logger(HrmService.name);
  constructor(private readonly prisma: PrismaService, private readonly redis: RedisService) {}
  async getDashboardStats(tenantId: string) {
    const totalEmployees = await this.prisma.employee.count({ where: { tenantId, deletedAt: null } });
    return { totalEmployees };
  }
}
