import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';

@Injectable()
export class EcommerceService {
  private readonly logger = new Logger(EcommerceService.name);
  constructor(private readonly prisma: PrismaService) {}
  async getDashboardStats(tenantId: string) {
    const totalOrders = await this.prisma.onlineOrder.count({ where: { tenantId } });
    return { totalOrders };
  }
}
