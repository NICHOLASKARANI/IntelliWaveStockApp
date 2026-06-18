import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
@Injectable()
export class MarketplaceService {
  constructor(private readonly prisma: PrismaService) {}
  async getIntegrations(tenantId: string) { return []; }
  async addIntegration(tenantId: string, provider: string, config: any) { return { id: 'new', provider }; }
  async removeIntegration(tenantId: string, id: string) { return { removed: true }; }
  async syncProducts(tenantId: string, provider: string, productIds?: string[]) { return { synced: 0 }; }
  async getOrders(tenantId: string, provider: string, params?: any) { return { data: [] }; }
}
