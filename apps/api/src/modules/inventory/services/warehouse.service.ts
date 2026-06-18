import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';

@Injectable()
export class WarehouseService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(tenantId: string) {
    return this.prisma.warehouse.findMany({ where: { tenantId, deletedAt: null }, orderBy: { createdAt: 'desc' } });
  }

  async create(tenantId: string, dto: any) {
    return this.prisma.warehouse.create({ data: { ...dto, tenantId } });
  }

  async update(tenantId: string, id: string, dto: any) {
    await this.prisma.warehouse.findFirstOrThrow({ where: { id, tenantId } });
    return this.prisma.warehouse.update({ where: { id }, data: dto });
  }

  async delete(tenantId: string, id: string) {
    await this.prisma.warehouse.update({ where: { id }, data: { deletedAt: new Date() } });
    return { message: 'Warehouse deleted.' };
  }
}