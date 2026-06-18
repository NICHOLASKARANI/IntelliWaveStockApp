import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
@Injectable()
export class DepartmentService {
  constructor(private readonly prisma: PrismaService) {}
  async findAll(tenantId: string) { return []; }
  async getTree(tenantId: string) { return []; }
  async create(tenantId: string, dto: any) { return { id: 'new', ...dto }; }
  async update(tenantId: string, id: string, dto: any) { return { id }; }
  async delete(tenantId: string, id: string) { return { deleted: true }; }
}
