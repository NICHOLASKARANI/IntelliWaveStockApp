import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';

@Injectable()
export class CategoryService {
  constructor(private readonly prisma: PrismaService, private readonly redis: RedisService) {}

  async findAll(tenantId: string) {
    return this.prisma.category.findMany({ where: { tenantId, deletedAt: null }, include: { _count: { select: { products: true } } } });
  }

  async getTree(tenantId: string) {
    const categories = await this.prisma.category.findMany({ where: { tenantId, deletedAt: null, parentId: null }, include: { children: true } });
    return { data: categories };
  }

  async create(tenantId: string, dto: any) {
    return this.prisma.category.create({ data: { ...dto, tenantId } });
  }

  async update(tenantId: string, id: string, dto: any) {
    await this.prisma.category.findFirstOrThrow({ where: { id, tenantId } });
    return this.prisma.category.update({ where: { id }, data: dto });
  }

  async delete(tenantId: string, id: string) {
    await this.prisma.category.update({ where: { id }, data: { deletedAt: new Date() } });
    return { message: 'Category deleted.' };
  }
}