import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { OpenAiProvider } from '../providers/openai.provider';

@Injectable()
export class ForecastingService {
  private readonly logger = new Logger(ForecastingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly openAi: OpenAiProvider,
  ) {}

  async forecastSales(tenantId: string, periods: number = 30, granularity: string = 'daily') {
    // Get historical sales data
    const historicalData = await this.getHistoricalSales(tenantId, periods);

    if (historicalData.length < 7) {
      return {
        forecast: [],
        confidence: 0,
        message: 'Insufficient historical data for accurate forecasting. Need at least 7 days of data.',
        recommendation: 'Continue recording sales to improve forecast accuracy.',
      };
    }

    // Calculate simple moving average and trend
    const forecast = this.calculateSalesForecast(historicalData, periods, granularity);

    // Calculate confidence based on data variance
    const variance = this.calculateVariance(historicalData.map((d) => d.total));
    const confidence = Math.max(0, Math.min(100, 100 - variance * 2));

    // Generate AI insights
    let aiInsights = '';
    try {
      const prompt = `Based on the following sales data, provide 3 key insights and predictions:
${JSON.stringify(historicalData.slice(-14), null, 2)}
Forecast for next ${periods} ${granularity} periods: ${JSON.stringify(forecast.slice(0, 7))}
Keep each insight under 100 characters. Format as bullet points.`;

      const response = await this.openAi.chat(
        'You are a business analytics expert. Provide concise, data-driven insights.',
        [],
        prompt,
      );
      aiInsights = response.content;
    } catch (error) {
      this.logger.warn('Failed to generate AI insights for forecast');
    }

    // Cache forecast
    await this.redis.set(
      `forecast:sales:${tenantId}:${granularity}`,
      { forecast, confidence, aiInsights },
      3600, // 1 hour
    );

    return {
      forecast,
      confidence,
      aiInsights,
      historicalData: historicalData.slice(-30),
      summary: {
        averageDaily: historicalData.reduce((sum, d) => sum + d.total, 0) / historicalData.length,
        trend: this.calculateTrend(historicalData),
        projectedGrowth: forecast.length > 0
          ? ((forecast[forecast.length - 1].predicted - historicalData[historicalData.length - 1].total) /
              historicalData[historicalData.length - 1].total) * 100
          : 0,
      },
    };
  }

  async forecastInventory(tenantId: string) {
    const products = await this.prisma.product.findMany({
      where: { tenantId, deletedAt: null, isActive: true, trackInventory: true },
      include: {
        stockItems: true,
        saleItems: {
          where: { sale: { saleDate: { gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) } } },
          select: { quantity: true, sale: { select: { saleDate: true } } },
        },
      },
      take: 50,
    });

    const forecasts = products.map((product) => {
      const totalStock = product.stockItems.reduce((sum, si) => sum + Number(si.quantity), 0);
      const totalSold = product.saleItems.reduce((sum, si) => sum + Number(si.quantity), 0);
      const dailyDemand = totalSold / 90; // 90 days of data
      const daysUntilStockout = dailyDemand > 0 ? Math.floor(totalStock / dailyDemand) : 999;

      return {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        currentStock: totalStock,
        dailyDemand: Number(dailyDemand.toFixed(2)),
        daysUntilStockout,
        reorderRecommended: daysUntilStockout < (product.reorderPoint || 14),
        suggestedOrder: dailyDemand > 0
          ? Math.ceil(dailyDemand * (product.reorderQuantity || 30) - totalStock)
          : 0,
        riskLevel: daysUntilStockout < 7 ? 'HIGH' : daysUntilStockout < 14 ? 'MEDIUM' : 'LOW',
      };
    });

    return {
      data: forecasts,
      summary: {
        highRisk: forecasts.filter((f) => f.riskLevel === 'HIGH').length,
        mediumRisk: forecasts.filter((f) => f.riskLevel === 'MEDIUM').length,
        lowRisk: forecasts.filter((f) => f.riskLevel === 'LOW').length,
        totalProducts: forecasts.length,
      },
    };
  }

  private async getHistoricalSales(tenantId: string, days: number) {
    const startDate = new Date(Date.now() - days * 2 * 24 * 60 * 60 * 1000); // Get 2x periods for better forecast

    const sales = await this.prisma.sale.findMany({
      where: {
        tenantId,
        saleDate: { gte: startDate },
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
      },
      select: { total: true, saleDate: true },
      orderBy: { saleDate: 'asc' },
    });

    // Group by date
    const grouped = sales.reduce((acc: any, sale) => {
      const date = sale.saleDate.toISOString().split('T')[0];
      if (!acc[date]) acc[date] = { date, total: 0, count: 0 };
      acc[date].total += Number(sale.total);
      acc[date].count++;
      return acc;
    }, {});

    return Object.values(grouped);
  }

  private calculateSalesForecast(historicalData: any[], periods: number, granularity: string): any[] {
    const values = historicalData.map((d) => d.total);
    const movingAvgWindow = Math.min(7, Math.floor(values.length / 3));

    // Calculate moving average
    const movingAvg = [];
    for (let i = movingAvgWindow - 1; i < values.length; i++) {
      const avg = values.slice(i - movingAvgWindow + 1, i + 1).reduce((sum, v) => sum + v, 0) / movingAvgWindow;
      movingAvg.push(avg);
    }

    // Calculate trend
    const recentAvg = movingAvg.slice(-3).reduce((sum, v) => sum + v, 0) / 3;
    const olderAvg = movingAvg.slice(-6, -3).reduce((sum, v) => sum + v, 0) / 3;
    const trend = recentAvg - olderAvg;

    // Generate forecast
    const lastValue = values[values.length - 1];
    const forecast = [];

    for (let i = 1; i <= periods; i++) {
      const seasonalityFactor = 1 + Math.sin((i / 7) * Math.PI) * 0.1; // Weekly seasonality
      const predicted = Math.max(0, lastValue + trend * i * seasonalityFactor);

      forecast.push({
        period: i,
        date: new Date(Date.now() + i * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        predicted: Number(predicted.toFixed(2)),
        lowerBound: Number((predicted * 0.85).toFixed(2)),
        upperBound: Number((predicted * 1.15).toFixed(2)),
      });
    }

    return forecast;
  }

  private calculateTrend(data: any[]): 'up' | 'down' | 'stable' {
    if (data.length < 7) return 'stable';

    const firstHalf = data.slice(0, Math.floor(data.length / 2));
    const secondHalf = data.slice(Math.floor(data.length / 2));

    const firstAvg = firstHalf.reduce((sum, d) => sum + d.total, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, d) => sum + d.total, 0) / secondHalf.length;

    const change = ((secondAvg - firstAvg) / firstAvg) * 100;

    if (change > 10) return 'up';
    if (change < -10) return 'down';
    return 'stable';
  }

  private calculateVariance(values: number[]): number {
    if (values.length < 2) return 0;
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
    return Math.sqrt(variance) / mean; // Coefficient of variation
  }
}