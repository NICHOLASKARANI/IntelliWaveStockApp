import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';

@Injectable()
export class BatchService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(tenantId: string, productId?: string) {
    const where: any = { product: { tenantId } };
    if (productId) where.productId = productId;
    return this.prisma.batch.findMany({ where, orderBy: { createdAt: 'desc' } });
  }

  async create(tenantId: string, dto: any) {
    return this.prisma.batch.create({ data: { ...dto } });
  }

  async getExpiringBatches(tenantId: string, days: number = 30) {
    const expiryDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return this.prisma.batch.findMany({
      where: { product: { tenantId }, expiryDate: { lte: expiryDate, gt: new Date() }, quantity: { gt: 0 } },
      include: { product: { select: { name: true, sku: true } } },
    });
  }
}