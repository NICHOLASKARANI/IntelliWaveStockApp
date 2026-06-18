import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
@Injectable()
export class LoyaltyService {
  constructor(private readonly prisma: PrismaService) {}
  async findAll(tenantId: string) { return []; }
  async create(tenantId: string, dto: any) { return { id: 'new' }; }
  async update(tenantId: string, id: string, dto: any) { return { id }; }
  async delete(tenantId: string, id: string) { return { deleted: true }; }
  async redeemPoints(tenantId: string, userId: string, dto: any) { return { redeemed: true }; }
  async getTransactions(tenantId: string, customerId?: string, params?: any) { return { data: [] }; }
}
