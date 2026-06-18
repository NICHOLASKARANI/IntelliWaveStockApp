import { Module } from '@nestjs/common';
import { AccountingController } from './accounting.controller';
import { AccountingService } from './accounting.service';
import { ChartOfAccountsService } from './services/chart-of-accounts.service';
import { JournalService } from './services/journal.service';
import { InvoiceService } from './services/invoice.service';
import { ExpenseService } from './services/expense.service';
import { TaxService } from './services/tax.service';
import { FinancialReportService } from './services/financial-report.service';
import { ReconciliationService } from './services/reconciliation.service';

@Module({
  controllers: [AccountingController],
  providers: [
    AccountingService,
    ChartOfAccountsService,
    JournalService,
    InvoiceService,
    ExpenseService,
    TaxService,
    FinancialReportService,
    ReconciliationService,
  ],
  exports: [AccountingService, InvoiceService, ExpenseService, FinancialReportService],
})
export class AccountingModule {}
