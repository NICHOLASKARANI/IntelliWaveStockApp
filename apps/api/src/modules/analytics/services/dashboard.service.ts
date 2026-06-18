import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async getDashboard(tenantId: string, branchId?: string, period: string = 'today') {
    const dateRange = this.getDateRange(period);
    const previousRange = this.getPreviousPeriodRange(period);

    // Fetch all data in parallel
    const [
      kpis,
      salesTrends,
      topProducts,
      salesByPayment,
      inventorySummary,
      recentSales,
      recentActivity,
      cashPosition,
      pendingOrders,
    ] = await Promise.all([
      this.getKPIs(tenantId, period),
      this.getSalesTrends(tenantId, dateRange),
      this.getTopProducts(tenantId, dateRange, 5),
      this.getSalesByPaymentMethod(tenantId, dateRange),
      this.getInventorySummary(tenantId),
      this.getRecentSales(tenantId, branchId, 10),
      this.getRecentActivity(tenantId, 15),
      this.getCashPosition(tenantId),
      this.getPendingCounts(tenantId),
    ]);

    return {
      kpis,
      charts: {
        salesTrends,
        topProducts,
        salesByPayment,
      },
      inventorySummary,
      recentSales,
      recentActivity,
      cashPosition,
      pendingOrders,
      period,
      generatedAt: new Date().toISOString(),
    };
  }

  async getKPIs(tenantId: string, period: string = 'today') {
    const dateRange = this.getDateRange(period);
    const previousRange = this.getPreviousPeriodRange(period);

    const [
      currentSales,
      previousSales,
      currentOrders,
      currentCustomers,
      previousCustomers,
      currentAvgOrder,
      productsSold,
      pendingInvoices,
    ] = await Promise.all([
      // Total revenue
      this.prisma.sale.aggregate({
        where: {
          tenantId,
          saleDate: { gte: dateRange.start, lte: dateRange.end },
          status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
        },
        _sum: { total: true },
      }),
      this.prisma.sale.aggregate({
        where: {
          tenantId,
          saleDate: { gte: previousRange.start, lte: previousRange.end },
          status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
        },
        _sum: { total: true },
      }),
      // Order count
      this.prisma.sale.count({
        where: {
          tenantId,
          saleDate: { gte: dateRange.start, lte: dateRange.end },
          status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
        },
      }),
      // New customers
      this.prisma.customer.count({
        where: {
          tenantId,
          createdAt: { gte: dateRange.start, lte: dateRange.end },
          deletedAt: null,
        },
      }),
      this.prisma.customer.count({
        where: {
          tenantId,
          createdAt: { gte: previousRange.start, lte: previousRange.end },
          deletedAt: null,
        },
      }),
      // Average order value
      this.prisma.sale.aggregate({
        where: {
          tenantId,
          saleDate: { gte: dateRange.start, lte: dateRange.end },
          status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
        },
        _avg: { total: true },
      }),
      // Products sold
      this.prisma.saleItem.aggregate({
        where: {
          sale: {
            tenantId,
            saleDate: { gte: dateRange.start, lte: dateRange.end },
            status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
          },
        },
        _sum: { quantity: true },
      }),
      // Pending invoices
      this.prisma.invoice.aggregate({
        where: {
          tenantId,
          status: { in: ['SENT', 'OVERDUE', 'PARTIALLY_PAID'] },
          balanceDue: { gt: 0 },
        },
        _sum: { balanceDue: true },
      }),
    ]);

    const currentRevenue = Number(currentSales._sum.total || 0);
    const previousRevenue = Number(previousSales._sum.total || 0);
    const revenueChange = previousRevenue > 0
      ? ((currentRevenue - previousRevenue) / previousRevenue) * 100
      : 0;

    const customerChange = previousCustomers > 0
      ? ((currentCustomers - previousCustomers) / previousCustomers) * 100
      : 0;

    // Gross profit (revenue - COGS)
    const grossProfit = currentRevenue * 0.3; // Simplified: assume 30% margin

    // Calculate top payment method
    const paymentMethods = await this.prisma.sale.groupBy({
      by: ['paymentMethod'],
      where: {
        tenantId,
        saleDate: { gte: dateRange.start, lte: dateRange.end },
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
      },
      _count: true,
    });

    const topPayment = paymentMethods.sort((a, b) => b._count - a._count)[0];

    return [
      {
        title: 'Total Revenue',
        value: `KES ${currentRevenue.toLocaleString()}`,
        change: revenueChange,
        trend: revenueChange >= 0 ? 'up' : 'down',
        icon: 'dollar',
        color: 'blue',
      },
      {
        title: 'Total Orders',
        value: currentOrders.toLocaleString(),
        change: 0,
        trend: 'up',
        icon: 'shopping-bag',
        color: 'green',
      },
      {
        title: 'New Customers',
        value: currentCustomers.toLocaleString(),
        change: customerChange,
        trend: customerChange >= 0 ? 'up' : 'down',
        icon: 'users',
        color: 'purple',
      },
      {
        title: 'Avg Order Value',
        value: `KES ${Math.round(currentAvgOrder._avg.total || 0).toLocaleString()}`,
        change: 0,
        trend: 'up',
        icon: 'trending-up',
        color: 'orange',
      },
      {
        title: 'Gross Profit',
        value: `KES ${Math.round(grossProfit).toLocaleString()}`,
        change: revenueChange,
        trend: revenueChange >= 0 ? 'up' : 'down',
        icon: 'dollar',
        color: 'emerald',
      },
      {
        title: 'Pending Invoices',
        value: `KES ${Math.round(Number(pendingInvoices._sum.balanceDue || 0)).toLocaleString()}`,
        change: 0,
        trend: 'down',
        icon: 'file-text',
        color: 'red',
      },
      {
        title: 'Top Payment',
        value: topPayment?.paymentMethod?.replace('_', ' ') || 'N/A',
        change: 0,
        trend: 'neutral',
        icon: 'credit-card',
        color: 'indigo',
      },
      {
        title: 'Items Sold',
        value: Math.round(Number(productsSold._sum.quantity || 0)).toLocaleString(),
        change: 0,
        trend: 'up',
        icon: 'package',
        color: 'teal',
      },
    ];
  }

  async getRecentActivity(tenantId: string, limit: number = 20) {
    // Combine recent sales, stock movements, and other activities
    const [recentSales, recentStockMovements, recentCustomers, recentInvoices] = await Promise.all([
      this.prisma.sale.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          invoiceNumber: true,
          total: true,
          status: true,
          createdAt: true,
          cashier: { select: { firstName: true, lastName: true } },
        },
      }),
      this.prisma.stockMovement.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          type: true,
          quantity: true,
          createdAt: true,
          product: { select: { name: true } },
          createdBy: { select: { firstName: true, lastName: true } },
        },
      }),
      this.prisma.customer.findMany({
        where: { tenantId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          companyName: true,
          createdAt: true,
        },
      }),
      this.prisma.invoice.findMany({
        where: { tenantId, status: { in: ['PAID', 'SENT'] } },
        orderBy: { updatedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          invoiceNumber: true,
          total: true,
          status: true,
          updatedAt: true,
          customer: { select: { firstName: true, lastName: true, companyName: true } },
        },
      }),
    ]);

    // Merge and sort activities
    const activities = [
      ...recentSales.map((s) => ({
        id: s.id,
        type: 'sale',
        title: `Sale ${s.invoiceNumber}`,
        description: `KES ${Number(s.total).toLocaleString()} by ${s.cashier?.firstName || 'Staff'}`,
        status: s.status,
        timestamp: s.createdAt,
      })),
      ...recentStockMovements.map((m) => ({
        id: m.id,
        type: 'stock_movement',
        title: `${m.type.replace('_', ' ')} - ${m.product?.name}`,
        description: `${m.quantity} units by ${m.createdBy?.firstName || 'System'}`,
        status: null,
        timestamp: m.createdAt,
      })),
      ...recentCustomers.map((c) => ({
        id: c.id,
        type: 'customer',
        title: 'New Customer',
        description: `${c.firstName || ''} ${c.lastName || ''} ${c.companyName || ''}`.trim(),
        status: null,
        timestamp: c.createdAt,
      })),
      ...recentInvoices.map((i) => ({
        id: i.id,
        type: 'invoice',
        title: `Invoice ${i.invoiceNumber}`,
        description: `KES ${Number(i.total).toLocaleString()} - ${i.status}`,
        status: i.status,
        timestamp: i.updatedAt,
      })),
    ];

    return activities
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
  }

  async getQuickStats(tenantId: string) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [
      todaySales,
      todayOrders,
      totalProducts,
      totalCustomers,
      totalEmployees,
      lowStockCount,
      pendingOrders,
      cashBalance,
    ] = await Promise.all([
      this.prisma.sale.aggregate({
        where: { tenantId, saleDate: { gte: today }, status: 'COMPLETED' },
        _sum: { total: true },
      }),
      this.prisma.sale.count({
        where: { tenantId, saleDate: { gte: today }, status: 'COMPLETED' },
      }),
      this.prisma.product.count({ where: { tenantId, deletedAt: null, isActive: true } }),
      this.prisma.customer.count({ where: { tenantId, deletedAt: null, isActive: true } }),
      this.prisma.employee.count({ where: { tenantId, deletedAt: null, employmentStatus: 'ACTIVE' } }),
      this.prisma.stockItem.count({
        where: {
          product: { tenantId, deletedAt: null, isActive: true },
          quantity: { lte: 5 },
        },
      }),
      this.prisma.onlineOrder.count({ where: { tenantId, status: 'PENDING' } }),
      0, // Cash balance would come from accounting module
    ]);

    return {
      todaySales: Number(todaySales._sum.total || 0),
      todayOrders,
      totalProducts,
      totalCustomers,
      totalEmployees,
      lowStockCount,
      pendingOrders,
      cashBalance,
    };
  }

  private async getSalesTrends(tenantId: string, dateRange: any) {
    const sales = await this.prisma.sale.findMany({
      where: {
        tenantId,
        saleDate: { gte: dateRange.start, lte: dateRange.end },
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
      },
      select: { total: true, saleDate: true },
      orderBy: { saleDate: 'asc' },
    });

    // Group by date
    const grouped = sales.reduce((acc: any, sale) => {
      const date = sale.saleDate.toISOString().split('T')[0];
      if (!acc[date]) acc[date] = { date, revenue: 0, orders: 0 };
      acc[date].revenue += Number(sale.total);
      acc[date].orders++;
      return acc;
    }, {});

    return Object.values(grouped);
  }

  private async getTopProducts(tenantId: string, dateRange: any, limit: number) {
    const topProducts = await this.prisma.saleItem.groupBy({
      by: ['productId'],
      where: {
        sale: {
          tenantId,
          saleDate: { gte: dateRange.start, lte: dateRange.end },
          status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
        },
      },
      _sum: { quantity: true, total: true },
      orderBy: { _sum: { total: 'desc' } },
      take: limit,
    });

    const productIds = topProducts.map((p) => p.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, sku: true, sellingPrice: true },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    return topProducts.map((p) => ({
      productId: p.productId,
      productName: productMap.get(p.productId)?.name || 'Unknown',
      sku: productMap.get(p.productId)?.sku,
      quantity: Number(p._sum.quantity || 0),
      revenue: Number(p._sum.total || 0),
    }));
  }

  private async getSalesByPaymentMethod(tenantId: string, dateRange: any) {
    const result = await this.prisma.sale.groupBy({
      by: ['paymentMethod'],
      where: {
        tenantId,
        saleDate: { gte: dateRange.start, lte: dateRange.end },
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
      },
      _sum: { total: true },
      _count: true,
    });

    return result.map((r) => ({
      method: r.paymentMethod,
      total: Number(r._sum.total || 0),
      count: r._count,
    }));
  }

  private async getInventorySummary(tenantId: string) {
    const [totalProducts, totalStock, stockValue, lowStock] = await Promise.all([
      this.prisma.product.count({ where: { tenantId, deletedAt: null, isActive: true } }),
      this.prisma.stockItem.aggregate({
        where: { product: { tenantId, deletedAt: null } },
        _sum: { quantity: true },
      }),
      this.prisma.stockItem.findMany({
        where: { product: { tenantId, deletedAt: null }, quantity: { gt: 0 } },
        include: { product: { select: { costPrice: true } } },
      }),
      this.prisma.stockItem.count({
        where: {
          product: { tenantId, deletedAt: null, isActive: true },
          quantity: { lte: 5 },
        },
      }),
    ]);

    const totalValue = stockValue.reduce(
      (sum, si) => sum + Number(si.quantity) * Number(si.product.costPrice),
      0,
    );

    return {
      totalProducts,
      totalStock: Number(totalStock._sum.quantity || 0),
      totalValue,
      lowStockCount: lowStock,
    };
  }

  private async getRecentSales(tenantId: string, branchId?: string, limit: number = 10) {
    return this.prisma.sale.findMany({
      where: {
        tenantId,
        ...(branchId ? { branchId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        customer: { select: { firstName: true, lastName: true } },
        cashier: { select: { firstName: true, lastName: true } },
        items: {
          include: { product: { select: { name: true } } },
        },
      },
    });
  }

  private async getCashPosition(tenantId: string) {
    const cashAccounts = await this.prisma.chartOfAccount.findMany({
      where: { tenantId, type: 'ASSET', subtype: { in: ['CASH', 'BANK'] }, isActive: true },
      include: {
        journalItems: {
          where: { journalEntry: { isPosted: true } },
          select: { debit: true, credit: true },
        },
      },
    });

    return cashAccounts.map((account) => ({
      name: account.name,
      balance: Number(account.openingBalance || 0) +
        account.journalItems.reduce((sum, item) => sum + Number(item.debit) - Number(item.credit), 0),
    }));
  }

  private async getPendingCounts(tenantId: string) {
    const [pendingSales, pendingOrders, pendingInvoices, pendingLeaves] = await Promise.all([
      this.prisma.sale.count({ where: { tenantId, status: 'PENDING' } }),
      this.prisma.onlineOrder.count({ where: { tenantId, status: 'PENDING' } }),
      this.prisma.invoice.count({ where: { tenantId, status: { in: ['SENT', 'OVERDUE'] }, balanceDue: { gt: 0 } } }),
      this.prisma.leave.count({ where: { employee: { tenantId }, status: 'PENDING' } }),
    ]);

    return {
      pendingSales,
      pendingOnlineOrders: pendingOrders,
      pendingInvoices,
      pendingLeaveRequests: pendingLeaves,
    };
  }

  private getDateRange(period: string) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    switch (period) {
      case 'today':
        return { start: today, end: now };
      case 'yesterday':
        const yesterday = new Date(today.getTime() - 86400000);
        return { start: yesterday, end: new Date(today.getTime() - 1) };
      case 'week':
        const weekStart = new Date(today.getTime() - 7 * 86400000);
        return { start: weekStart, end: now };
      case 'month':
        const monthStart = new Date(today.getTime() - 30 * 86400000);
        return { start: monthStart, end: now };
      case 'year':
        const yearStart = new Date(now.getFullYear(), 0, 1);
        return { start: yearStart, end: now };
      default:
        return { start: today, end: now };
    }
  }

  private getPreviousPeriodRange(period: string) {
    const current = this.getDateRange(period);
    const duration = current.end.getTime() - current.start.getTime();

    return {
      start: new Date(current.start.getTime() - duration),
      end: new Date(current.start.getTime() - 1),
    };
  }
}