import {
  Controller, Get, Post, Body, Param, Query, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { RolesGuard } from '@core/guards/roles.guard';
import { PermissionsGuard } from '@core/guards/permissions.guard';
import { TenantGuard } from '@core/guards/tenant.guard';
import { RequirePermissions } from '@core/decorators/permissions.decorator';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { AuditLog } from '@core/decorators/audit-log.decorator';
import { AiService } from './ai.service';
import { AICopilotService } from './services/ai-copilot.service';
import { ForecastingService } from './services/forecasting.service';
import { FraudDetectionService } from './services/fraud-detection.service';
import { PricingService } from './services/pricing.service';
import { CashFlowService } from './services/cash-flow.service';
import { InventoryPredictionService } from './services/inventory-prediction.service';

@ApiTags('AI')
@Controller('ai')
@UseGuards(TenantGuard, RolesGuard, PermissionsGuard)
@ApiBearerAuth('JWT-auth')
export class AiController {
  constructor(
    private readonly aiService: AiService,
    private readonly copilotService: AICopilotService,
    private readonly forecastingService: ForecastingService,
    private readonly fraudDetectionService: FraudDetectionService,
    private readonly pricingService: PricingService,
    private readonly cashFlowService: CashFlowService,
    private readonly inventoryPredictionService: InventoryPredictionService,
  ) {}

  // ==========================================================================
  // AI COPILOT (CHAT)
  // ==========================================================================

  @Get('copilot/sessions')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'List AI chat sessions' })
  async getSessions(@CurrentUser() user: any) {
    return this.copilotService.getSessions(user.id, user.tenantId);
  }

  @Get('copilot/sessions/:id')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get chat session by ID' })
  async getSession(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.copilotService.getSession(user.id, id);
  }

  @Post('copilot/chat')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Send message to AI Copilot' })
  @HttpCode(HttpStatus.OK)
  async chat(
    @CurrentUser() user: any,
    @Body() body: { message: string; sessionId?: string; context?: string },
  ) {
    return this.copilotService.chat(
      user.tenantId,
      user.id,
      body.message,
      body.sessionId,
      body.context,
    );
  }

  @Post('copilot/sessions')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Create new chat session' })
  @HttpCode(HttpStatus.CREATED)
  async createSession(
    @CurrentUser() user: any,
    @Body() body: { title?: string },
  ) {
    return this.copilotService.createSession(user.id, user.tenantId, body.title);
  }

  @Post('copilot/sessions/:id/clear')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Clear chat session history' })
  @HttpCode(HttpStatus.OK)
  async clearSession(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.copilotService.clearSession(user.id, id);
  }

  // ==========================================================================
  // QUICK AI ACTIONS
  // ==========================================================================

  @Post('copilot/quick/analyze-sales')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Quick sales analysis' })
  async quickAnalyzeSales(
    @CurrentUser() user: any,
    @Query('period') period?: string,
  ) {
    return this.copilotService.quickAction(user.tenantId, 'analyze_sales', { period });
  }

  @Post('copilot/quick/analyze-inventory')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Quick inventory analysis' })
  async quickAnalyzeInventory(@CurrentUser() user: any) {
    return this.copilotService.quickAction(user.tenantId, 'analyze_inventory', {});
  }

  @Post('copilot/quick/business-summary')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Quick business summary' })
  async quickBusinessSummary(@CurrentUser() user: any) {
    return this.copilotService.quickAction(user.tenantId, 'business_summary', {});
  }

  // ==========================================================================
  // FORECASTING & PREDICTIONS
  // ==========================================================================

  @Get('forecast/sales')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get sales forecast' })
  @ApiQuery({ name: 'periods', required: false, description: 'Number of periods to forecast' })
  @ApiQuery({ name: 'granularity', required: false, description: 'daily, weekly, monthly' })
  async getSalesForecast(
    @CurrentUser() user: any,
    @Query('periods') periods?: number,
    @Query('granularity') granularity?: string,
  ) {
    return this.forecastingService.forecastSales(
      user.tenantId,
      periods || 30,
      granularity || 'daily',
    );
  }

  @Get('forecast/inventory')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get inventory demand forecast' })
  async getInventoryForecast(@CurrentUser() user: any) {
    return this.forecastingService.forecastInventory(user.tenantId);
  }

  @Get('predict/reorder')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get reorder predictions' })
  async getReorderPredictions(@CurrentUser() user: any) {
    return this.inventoryPredictionService.predictReorder(user.tenantId);
  }

  @Get('predict/demand')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get demand predictions for products' })
  async getDemandPredictions(
    @CurrentUser() user: any,
    @Query('productIds') productIds?: string,
  ) {
    const ids = productIds ? productIds.split(',') : [];
    return this.inventoryPredictionService.predictDemand(user.tenantId, ids);
  }

  // ==========================================================================
  // FRAUD DETECTION
  // ==========================================================================

  @Get('detect/fraud')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get fraud detection alerts' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getFraudAlerts(
    @CurrentUser() user: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.fraudDetectionService.detectAnomalies(
      user.tenantId,
      startDate,
      endDate,
    );
  }

  @Get('detect/fraud/score')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get fraud risk score for the business' })
  async getFraudScore(@CurrentUser() user: any) {
    return this.fraudDetectionService.getRiskScore(user.tenantId);
  }

  // ==========================================================================
  // PRICING RECOMMENDATIONS
  // ==========================================================================

  @Get('recommend/pricing')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get pricing recommendations' })
  @ApiQuery({ name: 'productId', required: false })
  async getPricingRecommendations(
    @CurrentUser() user: any,
    @Query('productId') productId?: string,
  ) {
    if (productId) {
      return this.pricingService.recommendForProduct(user.tenantId, productId);
    }
    return this.pricingService.recommendAll(user.tenantId);
  }

  @Get('recommend/pricing/optimize')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get price optimization suggestions' })
  async getPriceOptimization(@CurrentUser() user: any) {
    return this.pricingService.optimizePrices(user.tenantId);
  }

  // ==========================================================================
  // CASH FLOW
  // ==========================================================================

  @Get('analyze/cashflow')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get cash flow analysis and forecast' })
  @ApiQuery({ name: 'periods', required: false })
  async getCashFlowAnalysis(
    @CurrentUser() user: any,
    @Query('periods') periods?: number,
  ) {
    return this.cashFlowService.analyze(user.tenantId, periods || 90);
  }

  @Get('analyze/cashflow/health')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get cash flow health score' })
  async getCashFlowHealth(@CurrentUser() user: any) {
    return this.cashFlowService.getHealthScore(user.tenantId);
  }

  // ==========================================================================
  // AI INSIGHTS DASHBOARD
  // ==========================================================================

  @Get('insights')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get AI-generated business insights' })
  async getInsights(@CurrentUser() user: any) {
    return this.aiService.getBusinessInsights(user.tenantId);
  }

  @Get('insights/daily-brief')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get daily business brief' })
  async getDailyBrief(@CurrentUser() user: any) {
    return this.aiService.getDailyBrief(user.tenantId);
  }

  @Get('stats')
  @RequirePermissions('ai.access')
  @ApiOperation({ summary: 'Get AI module usage statistics' })
  async getStats(@CurrentUser() user: any) {
    return this.aiService.getStats(user.tenantId);
  }
}