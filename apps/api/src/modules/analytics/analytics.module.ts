import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { DashboardService } from './services/dashboard.service';
import { SalesAnalyticsService } from './services/sales-analytics.service';
import { InventoryAnalyticsService } from './services/inventory-analytics.service';
import { FinanceAnalyticsService } from './services/finance-analytics.service';
import { CustomerAnalyticsService } from './services/customer-analytics.service';
import { EmployeeAnalyticsService } from './services/employee-analytics.service';
import { ReportGeneratorService } from './services/report-generator.service';
import { ExportService } from './services/export.service';

@Module({
  controllers: [AnalyticsController],
  providers: [
    AnalyticsService,
    DashboardService,
    SalesAnalyticsService,
    InventoryAnalyticsService,
    FinanceAnalyticsService,
    CustomerAnalyticsService,
    EmployeeAnalyticsService,
    ReportGeneratorService,
    ExportService,
  ],
  exports: [AnalyticsService, DashboardService, ReportGeneratorService],
})
export class AnalyticsModule {}
