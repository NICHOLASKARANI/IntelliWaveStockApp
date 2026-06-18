import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';

@Injectable()
export class CrmService {
  private readonly logger = new Logger(CrmService.name);
  constructor(private readonly prisma: PrismaService) {}
  async getDashboardStats(tenantId: string) {
    const totalCustomers = await this.prisma.customer.count({ where: { tenantId, deletedAt: null } });
    return { totalCustomers };
  }
}
