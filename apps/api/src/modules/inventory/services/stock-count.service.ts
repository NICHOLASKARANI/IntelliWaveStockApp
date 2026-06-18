import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';

@Injectable()
export class StockCountService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(tenantId: string, warehouseId?: string, status?: string) {
    const where: any = { tenantId };
    if (warehouseId) where.warehouseId = warehouseId;
    if (status) where.status = status;
    return this.prisma.stockCount.findMany({ where, orderBy: { createdAt: 'desc' } });
  }

  async create(tenantId: string, userId: string, dto: any) {
    return this.prisma.stockCount.create({
      data: { tenantId, warehouseId: dto.warehouseId, countNumber: `SC-${Date.now()}`, status: 'DRAFT', countedById: userId },
    });
  }

  async update(tenantId: string, id: string, dto: any) {
    return this.prisma.stockCount.update({ where: { id }, data: dto });
  }

  async complete(tenantId: string, userId: string, id: string) {
    return this.prisma.stockCount.update({ where: { id }, data: { status: 'COMPLETED', completedAt: new Date() } });
  }

  async approve(tenantId: string, userId: string, id: string) {
    return this.prisma.stockCount.update({ where: { id }, data: { status: 'APPROVED', approvedById: userId, approvedAt: new Date() } });
  }
}