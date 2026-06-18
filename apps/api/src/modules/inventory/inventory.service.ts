import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService, private readonly redis: RedisService) {}
  async getDashboardStats(tenantId: string) {
    const [totalProducts] = await Promise.all([
      this.prisma.product.count({ where: { tenantId, deletedAt: null, isActive: true } }),
    ]);
    return { totalProducts };
  }
}
