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
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { RolesGuard } from '@core/guards/roles.guard';
import { PermissionsGuard } from '@core/guards/permissions.guard';
import { TenantGuard } from '@core/guards/tenant.guard';
import { RequirePermissions } from '@core/decorators/permissions.decorator';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { AuditLog } from '@core/decorators/audit-log.decorator';
import { Public } from '@core/decorators/public.decorator';
import { PosService } from './pos.service';
import { SaleService } from './services/sale.service';
import { CashRegisterService } from './services/cash-register.service';
import { ReceiptService } from './services/receipt.service';
import {
  CreateSaleDto,
  UpdateSaleDto,
  VoidSaleDto,
  RefundSaleDto,
  CreateCashRegisterDto,
  CloseCashRegisterDto,
  ApplyDiscountDto,
  SaleQueryDto,
} from './dto/pos.dto';

@ApiTags('POS')
@Controller('pos')
@UseGuards(TenantGuard, RolesGuard, PermissionsGuard)
@ApiBearerAuth('JWT-auth')
export class PosController {
  constructor(
    private readonly posService: PosService,
    private readonly saleService: SaleService,
    private readonly cashRegisterService: CashRegisterService,
    private readonly receiptService: ReceiptService,
  ) {}

  // ==========================================================================
  // SALES
  // ==========================================================================

  @Get('sales')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'List all sales' })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'paymentMethod', required: false })
  @ApiQuery({ name: 'customerId', required: false })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'search', required: false })
  async findAllSales(
    @CurrentUser() user: any,
    @Query() query: SaleQueryDto,
  ) {
    return this.saleService.findAll(user.tenantId, query);
  }

  @Get('sales/:id')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get sale by ID' })
  async findSaleById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.saleService.findById(user.tenantId, id);
  }

  @Get('sales/number/:invoiceNumber')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get sale by invoice number' })
  async findSaleByInvoiceNumber(
    @CurrentUser() user: any,
    @Param('invoiceNumber') invoiceNumber: string,
  ) {
    return this.saleService.findByInvoiceNumber(user.tenantId, invoiceNumber);
  }

  @Post('sales')
  @RequirePermissions('sales.create')
  @AuditLog('CREATE_SALE', 'Sale')
  @ApiOperation({ summary: 'Create new sale' })
  @HttpCode(HttpStatus.CREATED)
  async createSale(
    @CurrentUser() user: any,
    @Body() dto: CreateSaleDto,
  ) {
    return this.saleService.create(user.tenantId, user.id, user.branchId, dto);
  }

  @Put('sales/:id')
  @RequirePermissions('sales.manage')
  @AuditLog('UPDATE_SALE', 'Sale')
  @ApiOperation({ summary: 'Update sale (before completion)' })
  async updateSale(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateSaleDto,
  ) {
    return this.saleService.update(user.tenantId, id, dto);
  }

  @Post('sales/:id/void')
  @RequirePermissions('sales.manage')
  @AuditLog('VOID_SALE', 'Sale')
  @ApiOperation({ summary: 'Void a sale' })
  @HttpCode(HttpStatus.OK)
  async voidSale(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: VoidSaleDto,
  ) {
    return this.saleService.void(user.tenantId, user.id, id, dto.reason);
  }

  @Post('sales/:id/refund')
  @RequirePermissions('sales.manage')
  @AuditLog('REFUND_SALE', 'Sale')
  @ApiOperation({ summary: 'Refund a sale' })
  @HttpCode(HttpStatus.OK)
  async refundSale(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: RefundSaleDto,
  ) {
    return this.saleService.refund(user.tenantId, user.id, id, dto);
  }

  @Post('sales/:id/discount')
  @RequirePermissions('sales.manage')
  @ApiOperation({ summary: 'Apply discount to sale' })
  async applyDiscount(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: ApplyDiscountDto,
  ) {
    return this.saleService.applyDiscount(user.tenantId, id, dto);
  }

  @Post('sales/:id/payment')
  @RequirePermissions('sales.create')
  @ApiOperation({ summary: 'Process payment for sale' })
  async processPayment(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() paymentDto: any,
  ) {
    return this.saleService.processPayment(user.tenantId, user.id, id, paymentDto);
  }

  // ==========================================================================
  // QUICK SALE (POS TERMINAL)
  // ==========================================================================

  @Post('quick-sale')
  @RequirePermissions('sales.create')
  @AuditLog('QUICK_SALE', 'Sale')
  @ApiOperation({ summary: 'Create quick sale (POS terminal)' })
  @HttpCode(HttpStatus.CREATED)
  async quickSale(
    @CurrentUser() user: any,
    @Body() dto: any,
  ) {
    return this.posService.quickSale(user.tenantId, user.id, user.branchId, dto);
  }

  @Post('quick-sale/calculate')
  @RequirePermissions('sales.create')
  @ApiOperation({ summary: 'Calculate sale totals' })
  async calculateTotals(
    @CurrentUser() user: any,
    @Body() dto: { items: any[]; discountType?: string; discountValue?: number },
  ) {
    return this.posService.calculateTotals(dto);
  }

  // ==========================================================================
  // CASH REGISTERS
  // ==========================================================================

  @Get('cash-registers')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'List cash registers' })
  async findAllCashRegisters(@CurrentUser() user: any) {
    return this.cashRegisterService.findAll(user.tenantId, user.branchId);
  }

  @Post('cash-registers/open')
  @RequirePermissions('sales.create')
  @AuditLog('OPEN_CASH_REGISTER', 'CashRegister')
  @ApiOperation({ summary: 'Open cash register' })
  @HttpCode(HttpStatus.CREATED)
  async openCashRegister(
    @CurrentUser() user: any,
    @Body() dto: CreateCashRegisterDto,
  ) {
    return this.cashRegisterService.open(user.tenantId, user.id, user.branchId, dto);
  }

  @Post('cash-registers/:id/close')
  @RequirePermissions('sales.manage')
  @AuditLog('CLOSE_CASH_REGISTER', 'CashRegister')
  @ApiOperation({ summary: 'Close cash register' })
  @HttpCode(HttpStatus.OK)
  async closeCashRegister(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: CloseCashRegisterDto,
  ) {
    return this.cashRegisterService.close(user.tenantId, user.id, id, dto);
  }

  @Get('cash-registers/:id/summary')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get cash register summary' })
  async getCashRegisterSummary(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.cashRegisterService.getSummary(user.tenantId, id);
  }

  @Get('cash-registers/active')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get active cash registers' })
  async getActiveCashRegisters(@CurrentUser() user: any) {
    return this.cashRegisterService.getActive(user.tenantId, user.branchId);
  }

  // ==========================================================================
  // RECEIPTS
  // ==========================================================================

  @Get('receipts/:saleId')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get receipt for a sale' })
  async getReceipt(
    @CurrentUser() user: any,
    @Param('saleId') saleId: string,
  ) {
    return this.receiptService.getReceipt(user.tenantId, saleId);
  }

  @Post('receipts/:saleId/print')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Print receipt' })
  async printReceipt(
    @CurrentUser() user: any,
    @Param('saleId') saleId: string,
  ) {
    return this.receiptService.printReceipt(user.tenantId, saleId);
  }

  @Post('receipts/:saleId/email')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Email receipt' })
  async emailReceipt(
    @CurrentUser() user: any,
    @Param('saleId') saleId: string,
    @Body('email') email: string,
  ) {
    return this.receiptService.emailReceipt(user.tenantId, saleId, email);
  }

  @Post('receipts/:saleId/sms')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Send receipt via SMS' })
  async smsReceipt(
    @CurrentUser() user: any,
    @Param('saleId') saleId: string,
    @Body('phone') phone: string,
  ) {
    return this.receiptService.smsReceipt(user.tenantId, saleId, phone);
  }

  // ==========================================================================
  // PAYMENT CALLBACKS (PUBLIC)
  // ==========================================================================

  @Public()
  @Post('callbacks/mpesa')
  @ApiOperation({ summary: 'M-Pesa payment callback' })
  async mpesaCallback(@Body() callback: any) {
    return this.posService.handleMpesaCallback(callback);
  }

  @Public()
  @Post('callbacks/stripe')
  @ApiOperation({ summary: 'Stripe payment webhook' })
  async stripeWebhook(@Req() req: any, @Body() event: any) {
    return this.posService.handleStripeWebhook(req.headers, event);
  }

  @Public()
  @Post('callbacks/flutterwave')
  @ApiOperation({ summary: 'Flutterwave payment webhook' })
  async flutterwaveWebhook(@Body() event: any) {
    return this.posService.handleFlutterwaveWebhook(event);
  }

  // ==========================================================================
  // DASHBOARD STATS
  // ==========================================================================

  @Get('stats')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get POS dashboard statistics' })
  async getStats(
    @CurrentUser() user: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.posService.getDashboardStats(
      user.tenantId,
      user.branchId,
      startDate,
      endDate,
    );
  }

  @Get('stats/today')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get today\'s POS statistics' })
  async getTodayStats(@CurrentUser() user: any) {
    const today = new Date().toISOString().split('T')[0];
    return this.posService.getDashboardStats(user.tenantId, user.branchId, today, today);
  }
}