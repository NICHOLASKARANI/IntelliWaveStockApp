import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class FraudDetectionService {
  private readonly logger = new Logger(FraudDetectionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async detectAnomalies(tenantId: string, startDate?: string, endDate?: string) {
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();

    const anomalies: any[] = [];

    // 1. Detect unusual sales patterns
    const voidedSales = await this.detectVoidedSalesAnomaly(tenantId, start, end);
    anomalies.push(...voidedSales);

    // 2. Detect unusual discounts
    const discountAnomalies = await this.detectDiscountAnomaly(tenantId, start, end);
    anomalies.push(...discountAnomalies);

    // 3. Detect after-hours transactions
    const afterHoursAnomalies = await this.detectAfterHoursAnomaly(tenantId, start, end);
    anomalies.push(...afterHoursAnomalies);

    // 4. Detect rapid consecutive transactions
    const rapidTransactions = await this.detectRapidTransactions(tenantId, start, end);
    anomalies.push(...rapidTransactions);

    // 5. Detect unusual refund patterns
    const refundAnomalies = await this.detectRefundAnomaly(tenantId, start, end);
    anomalies.push(...refundAnomalies);

    // 6. Detect employee-specific anomalies
    const employeeAnomalies = await this.detectEmployeeAnomaly(tenantId, start, end);
    anomalies.push(...employeeAnomalies);

    // Sort by severity
    anomalies.sort((a, b) => b.severity - a.severity);

    // Cache results
    await this.redis.set(
      `fraud:alerts:${tenantId}`,
      anomalies,
      3600,
    );

    return {
      data: anomalies,
      summary: {
        totalAlerts: anomalies.length,
        critical: anomalies.filter((a) => a.severity >= 80).length,
        high: anomalies.filter((a) => a.severity >= 60 && a.severity < 80).length,
        medium: anomalies.filter((a) => a.severity >= 40 && a.severity < 60).length,
        low: anomalies.filter((a) => a.severity < 40).length,
      },
      period: { start: start.toISOString(), end: end.toISOString() },
    };
  }

  async getRiskScore(tenantId: string): Promise<{ score: number; level: string; factors: string[] }> {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      voidedCount,
      totalSales,
      refundCount,
      afterHoursCount,
      highDiscountCount,
      employeeAnomalyCount,
    ] = await Promise.all([
      this.prisma.sale.count({
        where: { tenantId, status: 'VOIDED', updatedAt: { gte: thirtyDaysAgo } },
      }),
      this.prisma.sale.count({
        where: { tenantId, saleDate: { gte: thirtyDaysAgo } },
      }),
      this.prisma.sale.count({
        where: { tenantId, status: { in: ['REFUNDED', 'PARTIALLY_REFUNDED'] }, updatedAt: { gte: thirtyDaysAgo } },
      }),
      this.prisma.sale.count({
        where: {
          tenantId,
          saleDate: { gte: thirtyDaysAgo },
          AND: [
            { saleDate: { gte: new Date(now.setHours(20, 0, 0, 0)) } },
          ],
        },
      }),
      this.prisma.sale.count({
        where: {
          tenantId,
          saleDate: { gte: thirtyDaysAgo },
          discountAmount: { gt: 0 },
        },
      }),
      0, // Placeholder for employee anomalies
    ]);

    let score = 100;
    const factors: string[] = [];

    const voidedRate = totalSales > 0 ? (voidedCount / totalSales) * 100 : 0;
    const refundRate = totalSales > 0 ? (refundCount / totalSales) * 100 : 0;

    if (voidedRate > 10) { score -= 30; factors.push('High voided sale rate'); }
    else if (voidedRate > 5) { score -= 15; factors.push('Elevated voided sale rate'); }

    if (refundRate > 8) { score -= 25; factors.push('High refund rate'); }
    else if (refundRate > 4) { score -= 10; factors.push('Elevated refund rate'); }

    if (afterHoursCount > 20) { score -= 15; factors.push('Unusual after-hours activity'); }

    if (highDiscountCount > totalSales * 0.3) { score -= 10; factors.push('High discount usage'); }

    score = Math.max(0, Math.min(100, score));

    const level = score >= 80 ? 'LOW' : score >= 60 ? 'MEDIUM' : score >= 40 ? 'HIGH' : 'CRITICAL';

    return { score, level, factors };
  }

  private async detectVoidedSalesAnomaly(tenantId: string, start: Date, end: Date) {
    const voidedSales = await this.prisma.sale.findMany({
      where: {
        tenantId,
        status: 'VOIDED',
        updatedAt: { gte: start, lte: end },
      },
      include: {
        cashier: { select: { id: true, firstName: true, lastName: true } },
        items: { include: { product: { select: { name: true } } } },
      },
    });

    // Group by cashier to detect patterns
    const byCashier = voidedSales.reduce((acc: any, sale) => {
      const key = sale.cashierId;
      if (!acc[key]) acc[key] = { cashier: sale.cashier, sales: [], total: 0 };
      acc[key].sales.push(sale);
      acc[key].total += Number(sale.total);
      return acc;
    }, {});

    const anomalies = [];

    for (const [cashierId, data] of Object.entries(byCashier) as any) {
      if (data.sales.length >= 3) {
        anomalies.push({
          type: 'VOIDED_SALES_PATTERN',
          title: `High voided sales by ${data.cashier?.firstName} ${data.cashier?.lastName}`,
          description: `${data.sales.length} sales voided totaling KES ${data.total.toLocaleString()}`,
          severity: Math.min(100, data.sales.length * 20),
          cashier: data.cashier,
          sales: data.sales.map((s: any) => ({ id: s.id, invoiceNumber: s.invoiceNumber, total: Number(s.total) })),
          detectedAt: new Date().toISOString(),
        });
      }
    }

    return anomalies;
  }

  private async detectDiscountAnomaly(tenantId: string, start: Date, end: Date) {
    const highDiscountSales = await this.prisma.sale.findMany({
      where: {
        tenantId,
        saleDate: { gte: start, lte: end },
        discountAmount: { gt: 0 },
      },
      include: {
        cashier: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    // Find sales where discount is > 30%
    const anomalies = highDiscountSales
      .filter((sale) => {
        const discountPct = (Number(sale.discountAmount) / Number(sale.subtotal + Number(sale.discountAmount))) * 100;
        return discountPct > 30;
      })
      .map((sale) => ({
        type: 'HIGH_DISCOUNT',
        title: `High discount on sale ${sale.invoiceNumber}`,
        description: `Discount of KES ${Number(sale.discountAmount).toLocaleString()} applied`,
        severity: Math.min(100, Math.round((Number(sale.discountAmount) / Number(sale.subtotal)) * 150)),
        sale: { id: sale.id, invoiceNumber: sale.invoiceNumber },
        cashier: sale.cashier,
        detectedAt: new Date().toISOString(),
      }));

    return anomalies;
  }

  private async detectAfterHoursAnomaly(tenantId: string, start: Date, end: Date) {
    const afterHoursSales = await this.prisma.sale.findMany({
      where: {
        tenantId,
        saleDate: { gte: start, lte: end },
      },
      include: {
        cashier: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    // Filter sales between 10 PM and 5 AM
    const anomalies = afterHoursSales
      .filter((sale) => {
        const hour = new Date(sale.saleDate).getHours();
        return hour >= 22 || hour < 5;
      })
      .slice(0, 20)
      .map((sale) => ({
        type: 'AFTER_HOURS',
        title: `After-hours sale ${sale.invoiceNumber}`,
        description: `Sale of KES ${Number(sale.total).toLocaleString()} at ${new Date(sale.saleDate).toLocaleTimeString()}`,
        severity: 30,
        sale: { id: sale.id, invoiceNumber: sale.invoiceNumber, total: Number(sale.total) },
        cashier: sale.cashier,
        detectedAt: new Date().toISOString(),
      }));

    return anomalies;
  }

  private async detectRapidTransactions(tenantId: string, start: Date, end: Date) {
    const sales = await this.prisma.sale.findMany({
      where: { tenantId, saleDate: { gte: start, lte: end } },
      orderBy: { saleDate: 'asc' },
      include: { cashier: { select: { id: true, firstName: true, lastName: true } } },
    });

    const anomalies = [];
    for (let i = 1; i < sales.length; i++) {
      const timeDiff = new Date(sales[i].saleDate).getTime() - new Date(sales[i - 1].saleDate).getTime();
      // Less than 30 seconds between transactions by same cashier
      if (timeDiff < 30000 && sales[i].cashierId === sales[i - 1].cashierId) {
        anomalies.push({
          type: 'RAPID_TRANSACTIONS',
          title: 'Rapid consecutive transactions',
          description: `2 transactions within ${Math.round(timeDiff / 1000)}s by ${sales[i].cashier?.firstName}`,
          severity: 25,
          sales: [sales[i - 1].id, sales[i].id],
          cashier: sales[i].cashier,
          detectedAt: new Date().toISOString(),
        });
      }
    }

    return anomalies.slice(0, 20);
  }

  private async detectRefundAnomaly(tenantId: string, start: Date, end: Date) {
    const refunds = await this.prisma.sale.findMany({
      where: {
        tenantId,
        status: { in: ['REFUNDED', 'PARTIALLY_REFUNDED'] },
        updatedAt: { gte: start, lte: end },
      },
      include: {
        cashier: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    // Check for refunds of sales from different cashier (potential collusion)
    const anomalies = refunds
      .filter((refund) => refund.cashierId !== refund.createdById)
      .map((refund) => ({
        type: 'REFUND_DIFFERENT_CASHIER',
        title: `Refund processed by different cashier`,
        description: `Sale ${refund.invoiceNumber} refunded by ${refund.cashier?.firstName}`,
        severity: 45,
        sale: { id: refund.id, invoiceNumber: refund.invoiceNumber, total: Number(refund.total) },
        detectedAt: new Date().toISOString(),
      }));

    return anomalies;
  }

  private async detectEmployeeAnomaly(tenantId: string, start: Date, end: Date) {
    // This would check for employees with unusual patterns
    // Placeholder for more sophisticated detection
    return [];
  }
}