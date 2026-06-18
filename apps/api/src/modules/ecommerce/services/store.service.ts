import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService) {}
  async findAll(tenantId: string) { return []; }
  async findById(tenantId: string, id: string) { return { id }; }
  async create(tenantId: string, body: any) { return { id: 'new', ...body }; }
  async update(tenantId: string, id: string, body: any) { return { id }; }
  async delete(tenantId: string, id: string) { return { deleted: true }; }
  async publish(tenantId: string, id: string) { return { published: true }; }
  async unpublish(tenantId: string, id: string) { return { unpublished: true }; }
  async getProducts(tenantId: string, storeId: string, params?: any) { return { data: [] }; }
  async addProducts(tenantId: string, storeId: string, productIds: string[]) { return { added: productIds.length }; }
  async removeProduct(tenantId: string, storeId: string, productId: string) { return { removed: true }; }
  async getPublicStore(slug: string) { return { slug }; }
  async getPublicProducts(slug: string, query: any) { return { data: [] }; }
  async getPublicProduct(slug: string, productId: string) { return { id: productId }; }
}
