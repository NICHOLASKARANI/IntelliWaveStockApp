import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';

@Injectable()
export class SalesAnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async getOverview(tenantId: string, query: any) {
    const { startDate, endDate, branchId, granularity = 'daily' } = query;
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 86400000);
    const end = endDate ? new Date(endDate) : new Date();

    const where: any = {
      tenantId,
      saleDate: { gte: start, lte: end },
      status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
    };
    if (branchId) where.branchId = branchId;

    const [totalSales, totalOrders, avgOrderValue, totalDiscounts, totalTax] = await Promise.all([
      this.prisma.sale.aggregate({ where, _sum: { total: true } }),
      this.prisma.sale.count({ where }),
      this.prisma.sale.aggregate({ where, _avg: { total: true } }),
      this.prisma.sale.aggregate({ where, _sum: { discountAmount: true } }),
      this.prisma.sale.aggregate({ where, _sum: { taxAmount: true } }),
    ]);

    // Get previous period for comparison
    const duration = end.getTime() - start.getTime();
    const prevStart = new Date(start.getTime() - duration);
    const prevEnd = new Date(start.getTime() - 1);

    const prevSales = await this.prisma.sale.aggregate({
      where: {
        tenantId,
        saleDate: { gte: prevStart, lte: prevEnd },
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
      },
      _sum: { total: true },
    });

    const currentTotal = Number(totalSales._sum.total || 0);
    const previousTotal = Number(prevSales._sum.total || 0);
    const growth = previousTotal > 0 ? ((currentTotal - previousTotal) / previousTotal) * 100 : 0;

    return {
      summary: {
        totalRevenue: currentTotal,
        totalOrders,
        avgOrderValue: Math.round(avgOrderValue._avg.total || 0),
        totalDiscounts: Number(totalDiscounts._sum.discountAmount || 0),
        totalTax: Number(totalTax._sum.taxAmount || 0),
        growth,
      },
      period: { start: start.toISOString(), end: end.toISOString() },
    };
  }

  async getTrends(tenantId: string, query: any) {
    const { startDate, endDate, granularity = 'daily' } = query;
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 86400000);
    const end = endDate ? new Date(endDate) : new Date();

    const sales = await this.prisma.sale.findMany({
      where: {
        tenantId,
        saleDate: { gte: start, lte: end },
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
      },
      select: { total: true, saleDate: true },
      orderBy: { saleDate: 'asc' },
    });

    // Group by granularity
    const grouped = this.groupByGranularity(sales, granularity);

    return {
      data: grouped,
      granularity,
      period: { start: start.toISOString(), end: end.toISOString() },
    };
  }

  async getByProduct(tenantId: string, query: any) {
    const { startDate, endDate, limit = 20 } = query;
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 86400000);
    const end = endDate ? new Date(endDate) : new Date();

    const productSales = await this.prisma.saleItem.groupBy({
      by: ['productId'],
      where: {
        sale: {
          tenantId,
          saleDate: { gte: start, lte: end },
          status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
        },
      },
      _sum: { quantity: true, total: true },
      _count: true,
      orderBy: { _sum: { total: 'desc' } },
      take: parseInt(String(limit)),
    });

    const productIds = productSales.map((p) => p.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        name: true,
        sku: true,
        sellingPrice: true,
        costPrice: true,
        category: { select: { name: true } },
      },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    return {
      data: productSales.map((ps) => {
        const product = productMap.get(ps.productId);
        const revenue = Number(ps._sum.total || 0);
        const quantity = Number(ps._sum.quantity || 0);
        const costPrice = Number(product?.costPrice || 0);
        const profit = revenue - costPrice * quantity;

        return {
          productId: ps.productId,
          productName: product?.name || 'Unknown',
          sku: product?.sku,
          category: product?.category?.name,
          quantity,
          revenue,
          profit,
          margin: revenue > 0 ? (profit / revenue) * 100 : 0,
          orders: ps._count,
        };
      }),
    };
  }

  async getByCategory(tenantId: string, query: any) {
    const { startDate, endDate } = query;
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 86400000);
    const end = endDate ? new Date(endDate) : new Date();

    const items = await this.prisma.saleItem.findMany({
      where: {
        sale: {
          tenantId,
          saleDate: { gte: start, lte: end },
          status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
        },
      },
      include: {
        product: { select: { category: { select: { name: true } } } },
      },
    });

    const grouped = items.reduce((acc: any, item) => {
      const category = item.product?.category?.name || 'Uncategorized';
      if (!acc[category]) acc[category] = { category, revenue: 0, quantity: 0, orders: 0 };
      acc[category].revenue += Number(item.total);
      acc[category].quantity += Number(item.quantity);
      acc[category].orders++;
      return acc;
    }, {});

    return { data: Object.values(grouped) };
  }

  async getByPaymentMethod(tenantId: string, query: any) {
    const { startDate, endDate } = query;
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 86400000);
    const end = endDate ? new Date(endDate) : new Date();

    const result = await this.prisma.sale.groupBy({
      by: ['paymentMethod'],
      where: {
        tenantId,
        saleDate: { gte: start, lte: end },
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
      },
      _sum: { total: true },
      _count: true,
    });

    const total = result.reduce((sum, r) => sum + Number(r._sum.total || 0), 0);

    return {
      data: result.map((r) => ({
        method: r.paymentMethod,
        total: Number(r._sum.total || 0),
        count: r._count,
        percentage: total > 0 ? (Number(r._sum.total || 0) / total) * 100 : 0,
      })),
      total,
    };
  }

  async getByBranch(tenantId: string, query: any) {
    const { startDate, endDate } = query;
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 86400000);
    const end = endDate ? new Date(endDate) : new Date();

    const result = await this.prisma.sale.groupBy({
      by: ['branchId'],
      where: {
        tenantId,
        saleDate: { gte: start, lte: end },
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
      },
      _sum: { total: true },
      _count: true,
    });

    const branchIds = result.map((r) => r.branchId);
    const branches = await this.prisma.branch.findMany({
      where: { id: { in: branchIds } },
      select: { id: true, name: true },
    });

    const branchMap = new Map(branches.map((b) => [b.id, b]));

    return {
      data: result.map((r) => ({
        branchId: r.branchId,
        branchName: branchMap.get(r.branchId)?.name || 'Unknown',
        total: Number(r._sum.total || 0),
        count: r._count,
      })),
    };
  }

  async getByHour(tenantId: string, query: any) {
    const { startDate, endDate } = query;
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 86400000);
    const end = endDate ? new Date(endDate) : new Date();

    const sales = await this.prisma.sale.findMany({
      where: {
        tenantId,
        saleDate: { gte: start, lte: end },
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
      },
      select: { total: true, saleDate: true },
    });

    const hourlyData = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      label: `${hour}:00`,
      revenue: 0,
      orders: 0,
    }));

    for (const sale of sales) {
      const hour = new Date(sale.saleDate).getHours();
      hourlyData[hour].revenue += Number(sale.total);
      hourlyData[hour].orders++;
    }

    return { data: hourlyData };
  }

  async getTopProducts(tenantId: string, query: any) {
    return this.getByProduct(tenantId, { ...query, limit: query.limit || 10 });
  }

  async getComparison(tenantId: string, query: any) {
    const {
      currentStart = new Date(Date.now() - 30 * 86400000).toISOString(),
      currentEnd = new Date().toISOString(),
      previousStart,
      previousEnd,
    } = query;

    const currStart = new Date(currentStart);
    const currEnd = new Date(currentEnd);
    const duration = currEnd.getTime() - currStart.getTime();
    const prevStart = previousStart ? new Date(previousStart) : new Date(currStart.getTime() - duration);
    const prevEnd = previousEnd ? new Date(previousEnd) : new Date(currStart.getTime() - 1);

    const [currentPeriod, previousPeriod] = await Promise.all([
      this.prisma.sale.aggregate({
        where: {
          tenantId,
          saleDate: { gte: currStart, lte: currEnd },
          status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
        },
        _sum: { total: true },
        _count: true,
      }),
      this.prisma.sale.aggregate({
        where: {
          tenantId,
          saleDate: { gte: prevStart, lte: prevEnd },
          status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
        },
        _sum: { total: true },
        _count: true,
      }),
    ]);

    const currentRevenue = Number(currentPeriod._sum.total || 0);
    const previousRevenue = Number(previousPeriod._sum.total || 0);
    const currentOrders = currentPeriod._count;
    const previousOrders = previousPeriod._count;

    return {
      current: {
        revenue: currentRevenue,
        orders: currentOrders,
        avgOrder: currentOrders > 0 ? currentRevenue / currentOrders : 0,
        period: { start: currStart.toISOString(), end: currEnd.toISOString() },
      },
      previous: {
        revenue: previousRevenue,
        orders: previousOrders,
        avgOrder: previousOrders > 0 ? previousRevenue / previousOrders : 0,
        period: { start: prevStart.toISOString(), end: prevEnd.toISOString() },
      },
      change: {
        revenue: previousRevenue > 0 ? ((currentRevenue - previousRevenue) / previousRevenue) * 100 : 0,
        orders: previousOrders > 0 ? ((currentOrders - previousOrders) / previousOrders) * 100 : 0,
      },
    };
  }

  private groupByGranularity(data: any[], granularity: string) {
    const grouped: any = {};

    for (const item of data) {
      const date = new Date(item.saleDate);
      let key: string;

      switch (granularity) {
        case 'hourly':
          key = `${date.toISOString().split('T')[0]} ${String(date.getHours()).padStart(2, '0')}:00`;
          break;
        case 'daily':
          key = date.toISOString().split('T')[0];
          break;
        case 'weekly':
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
          break;
        case 'monthly':
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          break;
        default:
          key = date.toISOString().split('T')[0];
      }

      if (!grouped[key]) grouped[key] = { period: key, revenue: 0, orders: 0 };
      grouped[key].revenue += Number(item.total);
      grouped[key].orders++;
    }

    return Object.values(grouped).sort((a: any, b: any) => a.period.localeCompare(b.period));
  }
}