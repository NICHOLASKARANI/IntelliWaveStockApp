import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
@Injectable()
export class LeaveService {
  constructor(private readonly prisma: PrismaService) {}
  async findAll(tenantId: string, query: any) { return { data: [] }; }
  async findById(tenantId: string, id: string) { return { id }; }
  async apply(tenantId: string, userId: string, dto: any) { return { applied: true }; }
  async update(tenantId: string, id: string, dto: any) { return { id }; }
  async approve(tenantId: string, userId: string, id: string) { return { approved: true }; }
  async reject(tenantId: string, userId: string, id: string, reason?: string) { return { rejected: true }; }
  async cancel(tenantId: string, id: string) { return { cancelled: true }; }
  async getBalance(tenantId: string, employeeId: string) { return { annual: 21, sick: 7 }; }
}
