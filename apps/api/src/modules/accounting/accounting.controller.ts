import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { RolesGuard } from '@core/guards/roles.guard';
import { PermissionsGuard } from '@core/guards/permissions.guard';
import { TenantGuard } from '@core/guards/tenant.guard';
import { RequirePermissions } from '@core/decorators/permissions.decorator';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { AuditLog } from '@core/decorators/audit-log.decorator';
import { AccountingService } from './accounting.service';
import { ChartOfAccountsService } from './services/chart-of-accounts.service';
import { JournalService } from './services/journal.service';
import { InvoiceService } from './services/invoice.service';
import { ExpenseService } from './services/expense.service';
import { TaxService } from './services/tax.service';
import { FinancialReportService } from './services/financial-report.service';
import { ReconciliationService } from './services/reconciliation.service';
import {
  CreateAccountDto,
  UpdateAccountDto,
  CreateJournalEntryDto,
  CreateInvoiceDto,
  UpdateInvoiceDto,
  CreateExpenseDto,
  UpdateExpenseDto,
  CreateTaxRateDto,
  PaymentReconciliationDto,
} from './dto/accounting.dto';

@ApiTags('Accounting')
@Controller('accounting')
@UseGuards(TenantGuard, RolesGuard, PermissionsGuard)
@ApiBearerAuth('JWT-auth')
export class AccountingController {
  constructor(
    private readonly accountingService: AccountingService,
    private readonly chartOfAccountsService: ChartOfAccountsService,
    private readonly journalService: JournalService,
    private readonly invoiceService: InvoiceService,
    private readonly expenseService: ExpenseService,
    private readonly taxService: TaxService,
    private readonly financialReportService: FinancialReportService,
    private readonly reconciliationService: ReconciliationService,
  ) {}

  // ==========================================================================
  // CHART OF ACCOUNTS
  // ==========================================================================

  @Get('chart-of-accounts')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'List all accounts' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'isActive', required: false })
  async findAllAccounts(
    @CurrentUser() user: any,
    @Query('type') type?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.chartOfAccountsService.findAll(user.tenantId, { type, isActive });
  }

  @Get('chart-of-accounts/tree')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get account tree structure' })
  async getAccountTree(@CurrentUser() user: any) {
    return this.chartOfAccountsService.getTree(user.tenantId);
  }

  @Get('chart-of-accounts/:id')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get account by ID' })
  async findAccountById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.chartOfAccountsService.findById(user.tenantId, id);
  }

  @Post('chart-of-accounts')
  @RequirePermissions('accounting.manage')
  @AuditLog('CREATE_ACCOUNT', 'ChartOfAccount')
  @ApiOperation({ summary: 'Create new account' })
  @HttpCode(HttpStatus.CREATED)
  async createAccount(
    @CurrentUser() user: any,
    @Body() dto: CreateAccountDto,
  ) {
    return this.chartOfAccountsService.create(user.tenantId, dto);
  }

  @Put('chart-of-accounts/:id')
  @RequirePermissions('accounting.manage')
  @AuditLog('UPDATE_ACCOUNT', 'ChartOfAccount')
  @ApiOperation({ summary: 'Update account' })
  async updateAccount(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateAccountDto,
  ) {
    return this.chartOfAccountsService.update(user.tenantId, id, dto);
  }

  @Delete('chart-of-accounts/:id')
  @RequirePermissions('accounting.manage')
  @ApiOperation({ summary: 'Deactivate account' })
  @HttpCode(HttpStatus.OK)
  async deleteAccount(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.chartOfAccountsService.deactivate(user.tenantId, id);
  }

  @Get('chart-of-accounts/:id/transactions')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get account transactions' })
  async getAccountTransactions(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Query('skip') skip?: number,
    @Query('take') take?: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.chartOfAccountsService.getTransactions(user.tenantId, id, {
      skip: skip ? parseInt(String(skip)) : 0,
      take: take ? parseInt(String(take)) : 50,
      startDate,
      endDate,
    });
  }

  // ==========================================================================
  // JOURNAL ENTRIES
  // ==========================================================================

  @Get('journals')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'List journal entries' })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'search', required: false })
  async findAllJournals(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.journalService.findAll(user.tenantId, query);
  }

  @Get('journals/:id')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get journal entry by ID' })
  async findJournalById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.journalService.findById(user.tenantId, id);
  }

  @Post('journals')
  @RequirePermissions('accounting.manage')
  @AuditLog('CREATE_JOURNAL', 'JournalEntry')
  @ApiOperation({ summary: 'Create journal entry' })
  @HttpCode(HttpStatus.CREATED)
  async createJournal(
    @CurrentUser() user: any,
    @Body() dto: CreateJournalEntryDto,
  ) {
    return this.journalService.create(user.tenantId, user.id, dto);
  }

  @Post('journals/:id/post')
  @RequirePermissions('accounting.manage')
  @AuditLog('POST_JOURNAL', 'JournalEntry')
  @ApiOperation({ summary: 'Post journal entry' })
  @HttpCode(HttpStatus.OK)
  async postJournal(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.journalService.post(user.tenantId, user.id, id);
  }

  @Post('journals/:id/reverse')
  @RequirePermissions('accounting.manage')
  @AuditLog('REVERSE_JOURNAL', 'JournalEntry')
  @ApiOperation({ summary: 'Reverse journal entry' })
  @HttpCode(HttpStatus.CREATED)
  async reverseJournal(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.journalService.reverse(user.tenantId, user.id, id);
  }

  // ==========================================================================
  // INVOICES
  // ==========================================================================

  @Get('invoices')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'List all invoices' })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'customerId', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'overdue', required: false })
  async findAllInvoices(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.invoiceService.findAll(user.tenantId, query);
  }

  @Get('invoices/:id')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get invoice by ID' })
  async findInvoiceById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.invoiceService.findById(user.tenantId, id);
  }

  @Post('invoices')
  @RequirePermissions('accounting.manage')
  @AuditLog('CREATE_INVOICE', 'Invoice')
  @ApiOperation({ summary: 'Create new invoice' })
  @HttpCode(HttpStatus.CREATED)
  async createInvoice(
    @CurrentUser() user: any,
    @Body() dto: CreateInvoiceDto,
  ) {
    return this.invoiceService.create(user.tenantId, user.id, dto);
  }

  @Put('invoices/:id')
  @RequirePermissions('accounting.manage')
  @AuditLog('UPDATE_INVOICE', 'Invoice')
  @ApiOperation({ summary: 'Update invoice' })
  async updateInvoice(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateInvoiceDto,
  ) {
    return this.invoiceService.update(user.tenantId, id, dto);
  }

  @Delete('invoices/:id')
  @RequirePermissions('accounting.manage')
  @AuditLog('VOID_INVOICE', 'Invoice')
  @ApiOperation({ summary: 'Void invoice' })
  @HttpCode(HttpStatus.OK)
  async voidInvoice(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.invoiceService.void(user.tenantId, id);
  }

  @Post('invoices/:id/send')
  @RequirePermissions('accounting.manage')
  @ApiOperation({ summary: 'Send invoice to customer' })
  async sendInvoice(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.invoiceService.send(user.tenantId, id);
  }

  @Post('invoices/:id/payment')
  @RequirePermissions('accounting.manage')
  @AuditLog('RECORD_PAYMENT', 'Invoice')
  @ApiOperation({ summary: 'Record payment for invoice' })
  async recordPayment(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() paymentDto: any,
  ) {
    return this.invoiceService.recordPayment(user.tenantId, user.id, id, paymentDto);
  }

  @Get('invoices/overdue')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get overdue invoices' })
  async getOverdueInvoices(@CurrentUser() user: any) {
    return this.invoiceService.getOverdue(user.tenantId);
  }

  @Get('invoices/stats')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get invoice statistics' })
  async getInvoiceStats(@CurrentUser() user: any) {
    return this.invoiceService.getStats(user.tenantId);
  }

  // ==========================================================================
  // EXPENSES
  // ==========================================================================

  @Get('expenses')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'List all expenses' })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'search', required: false })
  async findAllExpenses(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.expenseService.findAll(user.tenantId, query);
  }

  @Get('expenses/:id')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get expense by ID' })
  async findExpenseById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.expenseService.findById(user.tenantId, id);
  }

  @Post('expenses')
  @RequirePermissions('accounting.manage')
  @AuditLog('CREATE_EXPENSE', 'Expense')
  @ApiOperation({ summary: 'Create new expense' })
  @HttpCode(HttpStatus.CREATED)
  async createExpense(
    @CurrentUser() user: any,
    @Body() dto: CreateExpenseDto,
  ) {
    return this.expenseService.create(user.tenantId, user.id, dto);
  }

  @Put('expenses/:id')
  @RequirePermissions('accounting.manage')
  @AuditLog('UPDATE_EXPENSE', 'Expense')
  @ApiOperation({ summary: 'Update expense' })
  async updateExpense(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateExpenseDto,
  ) {
    return this.expenseService.update(user.tenantId, id, dto);
  }

  @Delete('expenses/:id')
  @RequirePermissions('accounting.manage')
  @ApiOperation({ summary: 'Delete expense' })
  @HttpCode(HttpStatus.OK)
  async deleteExpense(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.expenseService.delete(user.tenantId, id);
  }

  @Post('expenses/:id/approve')
  @RequirePermissions('accounting.manage')
  @AuditLog('APPROVE_EXPENSE', 'Expense')
  @ApiOperation({ summary: 'Approve expense' })
  async approveExpense(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.expenseService.approve(user.tenantId, user.id, id);
  }

  @Post('expenses/:id/reject')
  @RequirePermissions('accounting.manage')
  @ApiOperation({ summary: 'Reject expense' })
  async rejectExpense(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.expenseService.reject(user.tenantId, user.id, id, reason);
  }

  // ==========================================================================
  // TAX MANAGEMENT
  // ==========================================================================

  @Get('taxes')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'List tax rates' })
  async findAllTaxRates(@CurrentUser() user: any) {
    return this.taxService.findAll(user.tenantId);
  }

  @Post('taxes')
  @RequirePermissions('accounting.manage')
  @ApiOperation({ summary: 'Create tax rate' })
  @HttpCode(HttpStatus.CREATED)
  async createTaxRate(
    @CurrentUser() user: any,
    @Body() dto: CreateTaxRateDto,
  ) {
    return this.taxService.create(user.tenantId, dto);
  }

  @Put('taxes/:id')
  @RequirePermissions('accounting.manage')
  @ApiOperation({ summary: 'Update tax rate' })
  async updateTaxRate(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: CreateTaxRateDto,
  ) {
    return this.taxService.update(user.tenantId, id, dto);
  }

  @Get('taxes/report')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get tax report' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getTaxReport(
    @CurrentUser() user: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.taxService.getReport(user.tenantId, startDate, endDate);
  }

  // ==========================================================================
  // FINANCIAL REPORTS
  // ==========================================================================

  @Get('reports/trial-balance')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get trial balance' })
  @ApiQuery({ name: 'asOfDate', required: false })
  async getTrialBalance(
    @CurrentUser() user: any,
    @Query('asOfDate') asOfDate?: string,
  ) {
    return this.financialReportService.getTrialBalance(user.tenantId, asOfDate);
  }

  @Get('reports/profit-loss')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get profit & loss statement' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getProfitLoss(
    @CurrentUser() user: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.financialReportService.getProfitLoss(user.tenantId, startDate, endDate);
  }

  @Get('reports/balance-sheet')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get balance sheet' })
  @ApiQuery({ name: 'asOfDate', required: false })
  async getBalanceSheet(
    @CurrentUser() user: any,
    @Query('asOfDate') asOfDate?: string,
  ) {
    return this.financialReportService.getBalanceSheet(user.tenantId, asOfDate);
  }

  @Get('reports/cash-flow')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get cash flow statement' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getCashFlow(
    @CurrentUser() user: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.financialReportService.getCashFlow(user.tenantId, startDate, endDate);
  }

  @Get('reports/accounts-receivable')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get accounts receivable aging' })
  async getAccountsReceivable(@CurrentUser() user: any) {
    return this.financialReportService.getAccountsReceivable(user.tenantId);
  }

  @Get('reports/accounts-payable')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get accounts payable aging' })
  async getAccountsPayable(@CurrentUser() user: any) {
    return this.financialReportService.getAccountsPayable(user.tenantId);
  }

  @Get('reports/general-ledger')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get general ledger' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getGeneralLedger(
    @CurrentUser() user: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.financialReportService.getGeneralLedger(user.tenantId, startDate, endDate);
  }

  // ==========================================================================
  // RECONCILIATION
  // ==========================================================================

  @Get('reconciliation/bank')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get bank reconciliation data' })
  @ApiQuery({ name: 'accountId', required: true })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getBankReconciliation(
    @CurrentUser() user: any,
    @Query('accountId') accountId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.reconciliationService.getBankReconciliation(user.tenantId, accountId, startDate, endDate);
  }

  @Post('reconciliation/bank')
  @RequirePermissions('accounting.manage')
  @AuditLog('RECONCILE_BANK', 'Reconciliation')
  @ApiOperation({ summary: 'Reconcile bank transaction' })
  @HttpCode(HttpStatus.OK)
  async reconcileBank(
    @CurrentUser() user: any,
    @Body() dto: PaymentReconciliationDto,
  ) {
    return this.reconciliationService.reconcile(user.tenantId, user.id, dto);
  }

  // ==========================================================================
  // DASHBOARD
  // ==========================================================================

  @Get('stats')
  @RequirePermissions('accounting.view')
  @ApiOperation({ summary: 'Get accounting dashboard statistics' })
  async getStats(@CurrentUser() user: any) {
    return this.accountingService.getDashboardStats(user.tenantId);
  }
}