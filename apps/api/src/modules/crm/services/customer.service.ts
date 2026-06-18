import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma } from '@prisma/client';

@Injectable()
export class CustomerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findAll(tenantId: string, query: any) {
    const {
      skip = 0,
      take = 20,
      search,
      group,
      isActive,
      sortBy = 'createdAt',
    } = query;

    const where: any = { tenantId, deletedAt: null };

    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { companyName: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (group) where.customerGroup = group;
    if (isActive === 'true') where.isActive = true;
    if (isActive === 'false') where.isActive = false;

    const [customers, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        skip: parseInt(String(skip)),
        take: parseInt(String(take)),
        orderBy: { [sortBy]: 'desc' },
        include: {
          _count: {
            select: {
              sales: true,
              invoices: true,
            },
          },
        },
      }),
      this.prisma.customer.count({ where }),
    ]);

    return {
      data: customers.map((c) => ({
        ...c,
        totalPurchases: c._count.sales,
        displayName: c.type === 'COMPANY' 
          ? c.companyName 
          : `${c.firstName || ''} ${c.lastName || ''}`.trim() || 'Unnamed',
      })),
      pagination: {
        page: Math.floor(parseInt(String(skip)) / parseInt(String(take))) + 1,
        limit: parseInt(String(take)),
        total,
        totalPages: Math.ceil(total / parseInt(String(take))),
      },
    };
  }

  async findById(tenantId: string, id: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        sales: {
          take: 10,
          orderBy: { saleDate: 'desc' },
          select: {
            id: true,
            invoiceNumber: true,
            total: true,
            status: true,
            saleDate: true,
          },
        },
        invoices: {
          where: { status: { not: 'PAID' } },
          select: {
            id: true,
            invoiceNumber: true,
            total: true,
            balanceDue: true,
            dueDate: true,
            status: true,
          },
        },
        loyaltyTrans: {
          take: 20,
          orderBy: { createdAt: 'desc' },
        },
        _count: {
          select: {
            sales: true,
            invoices: true,
          },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found.');
    }

    // Calculate metrics
    const totalRevenue = await this.prisma.sale.aggregate({
      where: { customerId: id, status: 'COMPLETED' },
      _sum: { total: true },
    });

    const avgOrderValue = totalRevenue._sum.total && customer._count.sales > 0
      ? Number(totalRevenue._sum.total) / customer._count.sales
      : 0;

    const lastPurchase = customer.sales[0]?.saleDate || null;

    return {
      ...customer,
      metrics: {
        totalRevenue: Number(totalRevenue._sum.total || 0),
        totalOrders: customer._count.sales,
        avgOrderValue,
        lastPurchase,
        outstandingBalance: customer.invoices.reduce(
          (sum, inv) => sum + Number(inv.balanceDue),
          0,
        ),
        loyaltyPoints: customer.loyaltyPoints,
      },
    };
  }

  async create(tenantId: string, userId: string, dto: any) {
    // Check duplicate phone if provided
    if (dto.phone) {
      const existing = await this.prisma.customer.findFirst({
        where: { tenantId, phone: dto.phone, deletedAt: null },
      });
      if (existing) {
        throw new BadRequestException('A customer with this phone number already exists.');
      }
    }

    const customer = await this.prisma.customer.create({
      data: {
        tenantId,
        type: dto.type || 'INDIVIDUAL',
        firstName: dto.firstName,
        lastName: dto.lastName,
        companyName: dto.companyName,
        email: dto.email,
        phone: dto.phone,
        phone2: dto.phone2,
        address: dto.address,
        city: dto.city,
        state: dto.state,
        country: dto.country,
        postalCode: dto.postalCode,
        taxId: dto.taxId,
        notes: dto.notes,
        customerGroup: dto.customerGroup,
        creditLimit: dto.creditLimit || 0,
        paymentTerms: dto.paymentTerms,
      },
    });

    this.eventEmitter.emit('customer.created', {
      tenantId,
      customerId: customer.id,
      customerName: customer.firstName 
        ? `${customer.firstName} ${customer.lastName}`
        : customer.companyName,
    });

    await this.redis.delByPattern(`customers:${tenantId}:*`);

    return customer;
  }

  async update(tenantId: string, id: string, dto: any) {
    await this.findById(tenantId, id);

    // Check phone uniqueness if changed
    if (dto.phone) {
      const existing = await this.prisma.customer.findFirst({
        where: { tenantId, phone: dto.phone, id: { not: id }, deletedAt: null },
      });
      if (existing) {
        throw new BadRequestException('A customer with this phone number already exists.');
      }
    }

    const updated = await this.prisma.customer.update({
      where: { id },
      data: {
        ...(dto.type && { type: dto.type }),
        ...(dto.firstName !== undefined && { firstName: dto.firstName }),
        ...(dto.lastName !== undefined && { lastName: dto.lastName }),
        ...(dto.companyName !== undefined && { companyName: dto.companyName }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.phone2 !== undefined && { phone2: dto.phone2 }),
        ...(dto.address !== undefined && { address: dto.address }),
        ...(dto.city !== undefined && { city: dto.city }),
        ...(dto.state !== undefined && { state: dto.state }),
        ...(dto.country !== undefined && { country: dto.country }),
        ...(dto.postalCode !== undefined && { postalCode: dto.postalCode }),
        ...(dto.taxId !== undefined && { taxId: dto.taxId }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
        ...(dto.customerGroup !== undefined && { customerGroup: dto.customerGroup }),
        ...(dto.creditLimit !== undefined && { creditLimit: dto.creditLimit }),
        ...(dto.paymentTerms !== undefined && { paymentTerms: dto.paymentTerms }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });

    await this.redis.delByPattern(`customers:${tenantId}:*`);
    await this.redis.del(`customer:${id}`);

    return updated;
  }

  async delete(tenantId: string, id: string) {
    await this.findById(tenantId, id);

    // Check for pending orders
    const pendingOrders = await this.prisma.sale.count({
      where: { customerId: id, status: { in: ['PENDING', 'ON_HOLD'] } },
    });

    if (pendingOrders > 0) {
      throw new BadRequestException(
        'Cannot delete customer with pending orders. Please complete or cancel them first.',
      );
    }

    await this.prisma.customer.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });

    await this.redis.delByPattern(`customers:${tenantId}:*`);
    await this.redis.del(`customer:${id}`);

    return { message: 'Customer deleted successfully.' };
  }

  async getPurchaseHistory(tenantId: string, customerId: string, params: any) {
    const { skip = 0, take = 20 } = params || {};

    const [sales, total] = await Promise.all([
      this.prisma.sale.findMany({
        where: { tenantId, customerId },
        skip: parseInt(String(skip)),
        take: parseInt(String(take)),
        orderBy: { saleDate: 'desc' },
        include: {
          items: {
            include: {
              product: { select: { name: true, sku: true } },
            },
          },
          payments: { select: { method: true, status: true } },
        },
      }),
      this.prisma.sale.count({ where: { tenantId, customerId } }),
    ]);

    return {
      data: sales,
      pagination: {
        page: Math.floor(parseInt(String(skip)) / parseInt(String(take))) + 1,
        limit: parseInt(String(take)),
        total,
        totalPages: Math.ceil(total / parseInt(String(take))),
      },
    };
  }

  async getTransactions(tenantId: string, customerId: string, params: any) {
    const { skip = 0, take = 20 } = params || {};

    const [transactions, total] = await Promise.all([
      this.prisma.payment.findMany({
        where: {
          tenantId,
          sale: { customerId },
        },
        skip: parseInt(String(skip)),
        take: parseInt(String(take)),
        orderBy: { paymentDate: 'desc' },
      }),
      this.prisma.payment.count({
        where: {
          tenantId,
          sale: { customerId },
        },
      }),
    ]);

    return { data: transactions, pagination: { total } };
  }

  async getGroups(tenantId: string) {
    const customers = await this.prisma.customer.findMany({
      where: { tenantId, deletedAt: null, customerGroup: { not: null } },
      select: { customerGroup: true },
      distinct: ['customerGroup'],
    });

    return customers.map((c) => c.customerGroup).filter(Boolean);
  }

  async getStats(tenantId: string) {
    const now = new Date();
    const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const [totalCustomers, newThisMonth, newLastMonth, activeCustomers] = await Promise.all([
      this.prisma.customer.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.customer.count({
        where: { tenantId, createdAt: { gte: thisMonth }, deletedAt: null },
      }),
      this.prisma.customer.count({
        where: {
          tenantId,
          createdAt: { gte: lastMonth, lt: thisMonth },
          deletedAt: null,
        },
      }),
      this.prisma.customer.count({
        where: {
          tenantId,
          deletedAt: null,
          sales: { some: { saleDate: { gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) } } },
        },
      }),
    ]);

    const growth = lastMonth > 0
      ? ((newThisMonth - newLastMonth) / lastMonth) * 100
      : 0;

    return {
      totalCustomers,
      newThisMonth,
      newLastMonth,
      growth,
      activeCustomers,
      activeRate: totalCustomers > 0 ? (activeCustomers / totalCustomers) * 100 : 0,
    };
  }

  async importFromFile(tenantId: string, userId: string, file: Express.Multer.File) {
    const { parse } = await import('csv-parse/sync');
    const records = parse(file.buffer.toString(), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    const results = { total: records.length, imported: 0, skipped: 0, errors: [] as any[] };

    for (const record of records) {
      try {
        await this.create(tenantId, userId, {
          type: record.type || 'INDIVIDUAL',
          firstName: record.first_name,
          lastName: record.last_name,
          companyName: record.company_name,
          email: record.email,
          phone: record.phone,
          address: record.address,
          city: record.city,
          country: record.country,
          notes: record.notes,
          customerGroup: record.group,
        });
        results.imported++;
      } catch (error) {
        results.skipped++;
        results.errors.push({ row: record, error: error.message });
      }
    }

    return results;
  }

  async exportToFile(tenantId: string, query: any) {
    const { data: customers } = await this.findAll(tenantId, { ...query, take: 100000 });

    const exportData = customers.map((c: any) => ({
      type: c.type,
      first_name: c.firstName || '',
      last_name: c.lastName || '',
      company_name: c.companyName || '',
      email: c.email || '',
      phone: c.phone || '',
      address: c.address || '',
      city: c.city || '',
      country: c.country || '',
      group: c.customerGroup || '',
      total_purchases: c._count?.sales || 0,
      loyalty_points: c.loyaltyPoints || 0,
    }));

    return { data: exportData, format: 'csv', totalRecords: exportData.length };
  }
}