import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';

@Injectable()
export class SerialNumberService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(tenantId: string, productId?: string, status?: string) {
    const where: any = { product: { tenantId } };
    if (productId) where.productId = productId;
    if (status) where.status = status;
    return this.prisma.serialNumber.findMany({ where, orderBy: { createdAt: 'desc' } });
  }

  async register(tenantId: string, dto: { productId: string; serialNumbers: string[]; warehouseId?: string }) {
    const data = dto.serialNumbers.map((sn) => ({ productId: dto.productId, serialNumber: sn, warehouseId: dto.warehouseId || null }));
    await this.prisma.serialNumber.createMany({ data });
    return { message: `${dto.serialNumbers.length} serial numbers registered.` };
  }
}