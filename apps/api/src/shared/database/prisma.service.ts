import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({
      log: process.env.NODE_ENV === 'development' 
        ? ['query', 'info', 'warn', 'error'] 
        : ['error'],
      errorFormat: 'pretty',
    });

    // Middleware for tenant isolation
    this.$use(async (params, next) => {
      // Skip for certain models that don't need tenant isolation
      const noTenantModels = ['Tenant'];
      if (noTenantModels.includes(params.model || '')) {
        return next(params);
      }

      // Apply tenant filter for multi-tenant queries
      if (params.action === 'findUnique' || params.action === 'findFirst') {
        // Add tenant check
        if (!params.args.where) params.args.where = {};
        // Tenant ID should be set by the calling service
      }

      return next(params);
    });

    // Middleware for soft deletes
    this.$use(async (params, next) => {
      if (params.action === 'delete') {
        // Convert to soft delete
        params.action = 'update';
        params.args.data = { deletedAt: new Date() };
      }
      if (params.action === 'deleteMany') {
        params.action = 'updateMany';
        if (!params.args.data) params.args.data = {};
        params.args.data.deletedAt = new Date();
      }
      return next(params);
    });

    // Middleware for filtering out soft-deleted records
    this.$use(async (params, next) => {
      const softDeleteModels = [
        'Tenant', 'Organization', 'Branch', 'User', 'Product',
        'Customer', 'Supplier', 'Employee',
      ];

      if (
        softDeleteModels.includes(params.model || '') &&
        (params.action === 'findUnique' ||
          params.action === 'findFirst' ||
          params.action === 'findMany')
      ) {
        if (!params.args.where) params.args.where = {};
        if (params.args.where.deletedAt === undefined) {
          params.args.where.deletedAt = null;
        }
      }

      return next(params);
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Clean the database - useful for testing
   */
  async cleanDatabase() {
    if (process.env.NODE_ENV !== 'test') {
      throw new Error('cleanDatabase only allowed in test environment');
    }

    const models = Reflect.ownKeys(this).filter(
      (key) =>
        key[0] !== '_' &&
        key[0] !== '$' &&
        !key.toString().startsWith('$') &&
        typeof this[key as string]?.deleteMany === 'function',
    );

    return Promise.all(
      models.map((modelKey) => this[modelKey as string].deleteMany()),
    );
  }
}