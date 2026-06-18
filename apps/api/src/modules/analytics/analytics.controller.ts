import {
  Controller, Get, Post, Delete, Body, Param, Query, UseGuards,
  HttpCode, HttpStatus, Res,
} from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import type { Response } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { RolesGuard } from '@core/guards/roles.guard';
import { PermissionsGuard } from '@core/guards/permissions.guard';
import { TenantGuard } from '@core/guards/tenant.guard';
import { RequirePermissions } from '@core/decorators/permissions.decorator';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { DashboardService } from './services/dashboard.service';
import { SalesAnalyticsService } from './services/sales-analytics.service';
import { InventoryAnalyticsService } from './services/inventory-analytics.service';
import { FinanceAnalyticsService } from './services/finance-analytics.service';
import { CustomerAnalyticsService } from './services/customer-analytics.service';
import { EmployeeAnalyticsService } from './services/employee-analytics.service';
import { ReportGeneratorService } from './services/report-generator.service';
import { ExportService } from './services/export.service';

@ApiTags('Analytics')
@Controller('analytics')
@UseGuards(TenantGuard, RolesGuard, PermissionsGuard)
@ApiBearerAuth('JWT-auth')
export class AnalyticsController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly salesAnalytics: SalesAnalyticsService,
    private readonly inventoryAnalytics: InventoryAnalyticsService,
    private readonly financeAnalytics: FinanceAnalyticsService,
    private readonly customerAnalytics: CustomerAnalyticsService,
    private readonly employeeAnalytics: EmployeeAnalyticsService,
    private readonly reportGenerator: ReportGeneratorService,
    private readonly exportService: ExportService,
  ) {}

  // ==========================================================================
  // MAIN DASHBOARD
  // ==========================================================================

  @Get('dashboard')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get main dashboard data' })
  @ApiQuery({ name: 'period', required: false, description: 'today, week, month, year' })
  async getDashboard(
    @CurrentUser() user: any,
    @Query('period') period?: string,
  ) {
    return this.dashboardService.getDashboard(user.tenantId, user.branchId, period || 'today');
  }

  @Get('dashboard/kpi')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get KPI cards data' })
  async getKPIs(
    @CurrentUser() user: any,
    @Query('period') period?: string,
  ) {
    return this.dashboardService.getKPIs(user.tenantId, period || 'today');
  }

  @Get('dashboard/recent-activity')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get recent activity feed' })
  async getRecentActivity(
    @CurrentUser() user: any,
    @Query('limit') limit?: number,
  ) {
    return this.dashboardService.getRecentActivity(user.tenantId, limit || 20);
  }

  @Get('dashboard/quick-stats')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get quick stats for all modules' })
  async getQuickStats(@CurrentUser() user: any) {
    return this.dashboardService.getQuickStats(user.tenantId);
  }

  // ==========================================================================
  // SALES ANALYTICS
  // ==========================================================================

  @Get('sales/overview')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get sales overview' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'granularity', required: false, description: 'hourly, daily, weekly, monthly' })
  async getSalesOverview(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.salesAnalytics.getOverview(user.tenantId, query);
  }

  @Get('sales/trends')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get sales trends' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'granularity', required: false })
  async getSalesTrends(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.salesAnalytics.getTrends(user.tenantId, query);
  }

  @Get('sales/by-product')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get sales by product' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getSalesByProduct(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.salesAnalytics.getByProduct(user.tenantId, query);
  }

  @Get('sales/by-category')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get sales by category' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getSalesByCategory(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.salesAnalytics.getByCategory(user.tenantId, query);
  }

  @Get('sales/by-payment-method')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get sales by payment method' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getSalesByPaymentMethod(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.salesAnalytics.getByPaymentMethod(user.tenantId, query);
  }

  @Get('sales/by-branch')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get sales by branch' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getSalesByBranch(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.salesAnalytics.getByBranch(user.tenantId, query);
  }

  @Get('sales/by-hour')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get sales by hour of day' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getSalesByHour(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.salesAnalytics.getByHour(user.tenantId, query);
  }

  @Get('sales/top-products')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get top selling products' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getTopProducts(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.salesAnalytics.getTopProducts(user.tenantId, query);
  }

  @Get('sales/comparison')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get period-over-period comparison' })
  @ApiQuery({ name: 'currentStart', required: false })
  @ApiQuery({ name: 'currentEnd', required: false })
  @ApiQuery({ name: 'previousStart', required: false })
  @ApiQuery({ name: 'previousEnd', required: false })
  async getSalesComparison(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.salesAnalytics.getComparison(user.tenantId, query);
  }

  // ==========================================================================
  // INVENTORY ANALYTICS
  // ==========================================================================

  @Get('inventory/overview')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get inventory overview' })
  async getInventoryOverview(@CurrentUser() user: any) {
    return this.inventoryAnalytics.getOverview(user.tenantId);
  }

  @Get('inventory/turnover')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get inventory turnover rates' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getInventoryTurnover(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.inventoryAnalytics.getTurnover(user.tenantId, query);
  }

  @Get('inventory/valuation')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get inventory valuation trends' })
  @ApiQuery({ name: 'periods', required: false })
  async getInventoryValuation(
    @CurrentUser() user: any,
    @Query('periods') periods?: number,
  ) {
    return this.inventoryAnalytics.getValuationTrends(user.tenantId, periods || 12);
  }

  @Get('inventory/movement')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get stock movement analytics' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getStockMovementAnalytics(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.inventoryAnalytics.getMovementAnalytics(user.tenantId, query);
  }

  @Get('inventory/abc-analysis')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get ABC analysis of inventory' })
  async getABCAnalysis(@CurrentUser() user: any) {
    return this.inventoryAnalytics.getABCAnalysis(user.tenantId);
  }

  // ==========================================================================
  // FINANCE ANALYTICS
  // ==========================================================================

  @Get('finance/overview')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get finance overview' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getFinanceOverview(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.financeAnalytics.getOverview(user.tenantId, query);
  }

  @Get('finance/revenue-expense')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get revenue vs expenses' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'granularity', required: false })
  async getRevenueExpense(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.financeAnalytics.getRevenueVsExpense(user.tenantId, query);
  }

  @Get('finance/cash-flow')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get cash flow analytics' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getCashFlowAnalytics(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.financeAnalytics.getCashFlowAnalytics(user.tenantId, query);
  }

  @Get('finance/profit-margins')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get profit margin analytics' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getProfitMargins(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.financeAnalytics.getProfitMargins(user.tenantId, query);
  }

  // ==========================================================================
  // CUSTOMER ANALYTICS
  // ==========================================================================

  @Get('customers/overview')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get customer overview' })
  async getCustomerOverview(@CurrentUser() user: any) {
    return this.customerAnalytics.getOverview(user.tenantId);
  }

  @Get('customers/retention')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get customer retention analytics' })
  @ApiQuery({ name: 'period', required: false })
  async getCustomerRetention(
    @CurrentUser() user: any,
    @Query('period') period?: string,
  ) {
    return this.customerAnalytics.getRetention(user.tenantId, period || 'monthly');
  }

  @Get('customers/segments')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get customer segments' })
  async getCustomerSegments(@CurrentUser() user: any) {
    return this.customerAnalytics.getSegments(user.tenantId);
  }

  @Get('customers/top')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get top customers' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getTopCustomers(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.customerAnalytics.getTopCustomers(user.tenantId, query);
  }

  @Get('customers/acquisition')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get customer acquisition trends' })
  @ApiQuery({ name: 'periods', required: false })
  async getCustomerAcquisition(
    @CurrentUser() user: any,
    @Query('periods') periods?: number,
  ) {
    return this.customerAnalytics.getAcquisitionTrends(user.tenantId, periods || 12);
  }

  // ==========================================================================
  // EMPLOYEE ANALYTICS
  // ==========================================================================

  @Get('employees/overview')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get employee overview' })
  async getEmployeeOverview(@CurrentUser() user: any) {
    return this.employeeAnalytics.getOverview(user.tenantId);
  }

  @Get('employees/performance')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get employee performance (sales)' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getEmployeePerformance(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.employeeAnalytics.getPerformance(user.tenantId, query);
  }

  @Get('employees/attendance')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get attendance analytics' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getAttendanceAnalytics(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.employeeAnalytics.getAttendanceAnalytics(user.tenantId, query);
  }

  // ==========================================================================
  // REPORTS
  // ==========================================================================

  @Get('reports/sales')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Generate sales report' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'format', required: false, description: 'json, pdf, excel, csv' })
  async generateSalesReport(
    @CurrentUser() user: any,
    @Query() query: any,
    @Res() res?: Response,
  ) {
    const report = await this.reportGenerator.generateSalesReport(user.tenantId, query);
    if (query.format === 'pdf') {
      return this.exportService.exportPDF(res, report, 'sales_report');
    }
    if (query.format === 'excel' || query.format === 'csv') {
      return this.exportService.exportCSV(res, report.data, 'sales_report');
    }
    return report;
  }

  @Get('reports/inventory')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Generate inventory report' })
  @ApiQuery({ name: 'warehouseId', required: false })
  @ApiQuery({ name: 'format', required: false })
  async generateInventoryReport(
    @CurrentUser() user: any,
    @Query() query: any,
    @Res() res?: Response,
  ) {
    const report = await this.reportGenerator.generateInventoryReport(user.tenantId, query);
    if (query.format === 'pdf') return this.exportService.exportPDF(res, report, 'inventory_report');
    if (query.format === 'excel') return this.exportService.exportCSV(res, report.data, 'inventory_report');
    return report;
  }

  @Get('reports/finance/pnl')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Generate Profit & Loss report' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'format', required: false })
  async generatePnLReport(
    @CurrentUser() user: any,
    @Query() query: any,
    @Res() res?: Response,
  ) {
    const report = await this.reportGenerator.generatePnLReport(user.tenantId, query);
    if (query.format === 'pdf') return this.exportService.exportPDF(res, report, 'pnl_report');
    return report;
  }

  @Get('reports/finance/balance-sheet')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Generate Balance Sheet report' })
  @ApiQuery({ name: 'asOfDate', required: false })
  @ApiQuery({ name: 'format', required: false })
  async generateBalanceSheetReport(
    @CurrentUser() user: any,
    @Query() query: any,
    @Res() res?: Response,
  ) {
    const report = await this.reportGenerator.generateBalanceSheet(user.tenantId, query.asOfDate);
    if (query.format === 'pdf') return this.exportService.exportPDF(res, report, 'balance_sheet');
    return report;
  }

  @Get('reports/tax')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Generate tax report' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'format', required: false })
  async generateTaxReport(
    @CurrentUser() user: any,
    @Query() query: any,
    @Res() res?: Response,
  ) {
    const report = await this.reportGenerator.generateTaxReport(user.tenantId, query);
    if (query.format === 'pdf') return this.exportService.exportPDF(res, report, 'tax_report');
    return report;
  }

  @Get('reports/custom')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Generate custom report' })
  @ApiQuery({ name: 'type', required: true })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'filters', required: false })
  @ApiQuery({ name: 'format', required: false })
  async generateCustomReport(
    @CurrentUser() user: any,
    @Query() query: any,
    @Res() res?: Response,
  ) {
    const report = await this.reportGenerator.generateCustomReport(user.tenantId, query);
    if (query.format === 'pdf') return this.exportService.exportPDF(res, report, 'custom_report');
    if (query.format === 'excel') return this.exportService.exportCSV(res, report.data, 'custom_report');
    return report;
  }

  @Get('reports/scheduled')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Get scheduled reports' })
  async getScheduledReports(@CurrentUser() user: any) {
    return this.reportGenerator.getScheduledReports(user.tenantId);
  }

  @Post('reports/schedule')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Schedule a report' })
  @HttpCode(HttpStatus.CREATED)
  async scheduleReport(
    @CurrentUser() user: any,
    @Body() body: { type: string; frequency: string; recipients: string[]; filters?: any },
  ) {
    return this.reportGenerator.scheduleReport(user.tenantId, body);
  }

  @Delete('reports/schedule/:id')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Delete scheduled report' })
  @HttpCode(HttpStatus.OK)
  async deleteScheduledReport(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.reportGenerator.deleteScheduledReport(user.tenantId, id);
  }
}


