import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
@Injectable()
export class PerformanceService {
  constructor(private readonly prisma: PrismaService) {}
  async findAll(tenantId: string, query: any) { return { data: [] }; }
  async create(tenantId: string, userId: string, dto: any) { return { id: 'new' }; }
  async update(tenantId: string, id: string, dto: any) { return { id }; }
}
