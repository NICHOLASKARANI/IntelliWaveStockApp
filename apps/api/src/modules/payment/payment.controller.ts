import {
  Controller, Get, Post, Body, Param, Query, UseGuards,
  HttpCode, HttpStatus, Req, Headers, RawBodyRequest,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { RolesGuard } from '@core/guards/roles.guard';
import { PermissionsGuard } from '@core/guards/permissions.guard';
import { TenantGuard } from '@core/guards/tenant.guard';
import { RequirePermissions } from '@core/decorators/permissions.decorator';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { AuditLog } from '@core/decorators/audit-log.decorator';
import { Public } from '@core/decorators/public.decorator';
import { PaymentService } from './payment.service';
import { MpesaService } from './gateways/mpesa.service';
import { StripeService } from './gateways/stripe.service';
import { FlutterwaveService } from './gateways/flutterwave.service';
import { PesapalService } from './gateways/pesapal.service';
import { SubscriptionBillingService } from './services/subscription-billing.service';

@ApiTags('Payments')
@Controller('payments')
@UseGuards(TenantGuard, RolesGuard, PermissionsGuard)
@ApiBearerAuth('JWT-auth')
export class PaymentController {
  constructor(
    private readonly paymentService: PaymentService,
    private readonly mpesaService: MpesaService,
    private readonly stripeService: StripeService,
    private readonly flutterwaveService: FlutterwaveService,
    private readonly pesapalService: PesapalService,
    private readonly billingService: SubscriptionBillingService,
  ) {}

  // ==========================================================================
  // TRANSACTIONS
  // ==========================================================================

  @Get('transactions')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'List payment transactions' })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'gateway', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async findAllTransactions(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.paymentService.findAllTransactions(user.tenantId, query);
  }

  @Get('transactions/:id')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get transaction by ID' })
  async findTransactionById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.paymentService.findTransactionById(user.tenantId, id);
  }

  @Get('methods')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get available payment methods' })
  async getPaymentMethods(@CurrentUser() user: any) {
    return this.paymentService.getPaymentMethods(user.tenantId);
  }

  // ==========================================================================
  // M-PESA
  // ==========================================================================

  @Post('mpesa/stk-push')
  @RequirePermissions('sales.create')
  @AuditLog('MPESA_STK_PUSH', 'Transaction')
  @ApiOperation({ summary: 'Initiate M-Pesa STK Push payment' })
  @HttpCode(HttpStatus.OK)
  async mpesaStkPush(
    @CurrentUser() user: any,
    @Body() body: {
      phoneNumber: string;
      amount: number;
      accountReference: string;
      transactionDesc?: string;
    },
  ) {
    return this.mpesaService.stkPush(
      user.tenantId,
      body.phoneNumber,
      body.amount,
      body.accountReference,
      body.transactionDesc,
    );
  }

  @Get('mpesa/status/:checkoutRequestId')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Query M-Pesa transaction status' })
  async mpesaStatus(
    @CurrentUser() user: any,
    @Param('checkoutRequestId') checkoutRequestId: string,
  ) {
    return this.mpesaService.queryStatus(user.tenantId, checkoutRequestId);
  }

  @Public()
  @Post('mpesa/callback')
  @ApiOperation({ summary: 'M-Pesa payment callback (Safaricom)' })
  @HttpCode(HttpStatus.OK)
  async mpesaCallback(@Body() callback: any) {
    return this.mpesaService.handleCallback(callback);
  }

  @Public()
  @Post('mpesa/confirmation')
  @ApiOperation({ summary: 'M-Pesa payment confirmation (Safaricom)' })
  @HttpCode(HttpStatus.OK)
  async mpesaConfirmation(@Body() confirmation: any) {
    return this.mpesaService.handleConfirmation(confirmation);
  }

  @Public()
  @Post('mpesa/validation')
  @ApiOperation({ summary: 'M-Pesa payment validation (Safaricom)' })
  @HttpCode(HttpStatus.OK)
  async mpesaValidation(@Body() validation: any) {
    return this.mpesaService.handleValidation(validation);
  }

  @Post('mpesa/b2c')
  @RequirePermissions('sales.manage')
  @AuditLog('MPESA_B2C', 'Transaction')
  @ApiOperation({ summary: 'Initiate M-Pesa B2C (Business to Customer) payment' })
  @HttpCode(HttpStatus.OK)
  async mpesaB2C(
    @CurrentUser() user: any,
    @Body() body: { phoneNumber: string; amount: number; remarks?: string },
  ) {
    return this.mpesaService.b2c(user.tenantId, body.phoneNumber, body.amount, body.remarks);
  }

  @Post('mpesa/b2b')
  @RequirePermissions('sales.manage')
  @AuditLog('MPESA_B2B', 'Transaction')
  @ApiOperation({ summary: 'Initiate M-Pesa B2B (Business to Business) payment' })
  @HttpCode(HttpStatus.OK)
  async mpesaB2B(
    @CurrentUser() user: any,
    @Body() body: { shortcode: string; amount: number; remarks?: string },
  ) {
    return this.mpesaService.b2b(user.tenantId, body.shortcode, body.amount, body.remarks);
  }

  @Post('mpesa/register-urls')
  @RequirePermissions('sales.manage')
  @ApiOperation({ summary: 'Register M-Pesa callback URLs' })
  async registerMpesaUrls(@CurrentUser() user: any) {
    return this.mpesaService.registerUrls(user.tenantId);
  }

  // ==========================================================================
  // STRIPE
  // ==========================================================================

  @Post('stripe/payment-intent')
  @RequirePermissions('sales.create')
  @ApiOperation({ summary: 'Create Stripe Payment Intent' })
  @HttpCode(HttpStatus.OK)
  async createStripePaymentIntent(
    @CurrentUser() user: any,
    @Body() body: { amount: number; currency?: string; description?: string; metadata?: any },
  ) {
    return this.stripeService.createPaymentIntent(user.tenantId, body);
  }

  @Post('stripe/checkout-session')
  @RequirePermissions('sales.create')
  @ApiOperation({ summary: 'Create Stripe Checkout Session' })
  @HttpCode(HttpStatus.OK)
  async createStripeCheckout(
    @CurrentUser() user: any,
    @Body() body: {
      items: { name: string; amount: number; quantity: number }[];
      successUrl?: string;
      cancelUrl?: string;
      customerEmail?: string;
    },
  ) {
    return this.stripeService.createCheckoutSession(user.tenantId, body);
  }

  @Public()
  @Post('stripe/webhook')
  @ApiOperation({ summary: 'Stripe webhook endpoint' })
  @HttpCode(HttpStatus.OK)
  async stripeWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string,
  ) {
    return this.stripeService.handleWebhook(req.rawBody, signature);
  }

  @Get('stripe/status/:paymentIntentId')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get Stripe payment status' })
  async stripeStatus(
    @CurrentUser() user: any,
    @Param('paymentIntentId') paymentIntentId: string,
  ) {
    return this.stripeService.getPaymentStatus(user.tenantId, paymentIntentId);
  }

  @Post('stripe/refund')
  @RequirePermissions('sales.manage')
  @AuditLog('STRIPE_REFUND', 'Transaction')
  @ApiOperation({ summary: 'Refund Stripe payment' })
  @HttpCode(HttpStatus.OK)
  async stripeRefund(
    @CurrentUser() user: any,
    @Body() body: { paymentIntentId: string; amount?: number },
  ) {
    return this.stripeService.refund(user.tenantId, body.paymentIntentId, body.amount);
  }

  // ==========================================================================
  // FLUTTERWAVE
  // ==========================================================================

  @Post('flutterwave/charge')
  @RequirePermissions('sales.create')
  @ApiOperation({ summary: 'Initiate Flutterwave charge' })
  @HttpCode(HttpStatus.OK)
  async flutterwaveCharge(
    @CurrentUser() user: any,
    @Body() body: {
      amount: number;
      currency?: string;
      email: string;
      phoneNumber?: string;
      paymentType?: string;
      txRef?: string;
      redirectUrl?: string;
    },
  ) {
    return this.flutterwaveService.charge(user.tenantId, body);
  }

  @Public()
  @Post('flutterwave/webhook')
  @ApiOperation({ summary: 'Flutterwave webhook endpoint' })
  @HttpCode(HttpStatus.OK)
  async flutterwaveWebhook(@Body() event: any, @Headers('verif-hash') hash: string) {
    return this.flutterwaveService.handleWebhook(event, hash);
  }

  @Get('flutterwave/verify/:transactionId')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Verify Flutterwave transaction' })
  async flutterwaveVerify(
    @CurrentUser() user: any,
    @Param('transactionId') transactionId: string,
  ) {
    return this.flutterwaveService.verify(user.tenantId, transactionId);
  }

  // ==========================================================================
  // PESAPAL
  // ==========================================================================

  @Post('pesapal/order')
  @RequirePermissions('sales.create')
  @ApiOperation({ summary: 'Create Pesapal order' })
  @HttpCode(HttpStatus.OK)
  async pesapalOrder(
    @CurrentUser() user: any,
    @Body() body: { amount: number; description: string; email?: string; phone?: string },
  ) {
    return this.pesapalService.createOrder(user.tenantId, body);
  }

  @Public()
  @Get('pesapal/callback')
  @ApiOperation({ summary: 'Pesapal redirect callback' })
  async pesapalCallback(@Query() query: any) {
    return this.pesapalService.handleCallback(query);
  }

  @Public()
  @Post('pesapal/ipn')
  @ApiOperation({ summary: 'Pesapal IPN (Instant Payment Notification)' })
  @HttpCode(HttpStatus.OK)
  async pesapalIpn(@Body() ipn: any) {
    return this.pesapalService.handleIpn(ipn);
  }

  @Get('pesapal/status/:orderTrackingId')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get Pesapal order status' })
  async pesapalStatus(
    @CurrentUser() user: any,
    @Param('orderTrackingId') orderTrackingId: string,
  ) {
    return this.pesapalService.getOrderStatus(user.tenantId, orderTrackingId);
  }

  // ==========================================================================
  // SUBSCRIPTION & BILLING
  // ==========================================================================

  @Get('subscription')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get current subscription' })
  async getSubscription(@CurrentUser() user: any) {
    return this.billingService.getSubscription(user.tenantId);
  }

  @Get('subscription/plans')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get available plans' })
  async getPlans(@CurrentUser() user: any) {
    return this.billingService.getPlans();
  }

  @Post('subscription/upgrade')
  @RequirePermissions('sales.manage')
  @AuditLog('UPGRADE_SUBSCRIPTION', 'Subscription')
  @ApiOperation({ summary: 'Upgrade subscription plan' })
  @HttpCode(HttpStatus.OK)
  async upgradeSubscription(
    @CurrentUser() user: any,
    @Body() body: { plan: string; paymentMethod: string },
  ) {
    return this.billingService.upgradePlan(user.tenantId, body.plan, body.paymentMethod);
  }

  @Post('subscription/cancel')
  @RequirePermissions('sales.manage')
  @AuditLog('CANCEL_SUBSCRIPTION', 'Subscription')
  @ApiOperation({ summary: 'Cancel subscription' })
  @HttpCode(HttpStatus.OK)
  async cancelSubscription(@CurrentUser() user: any) {
    return this.billingService.cancelSubscription(user.tenantId);
  }

  @Get('subscription/invoices')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get subscription invoices' })
  async getSubscriptionInvoices(@CurrentUser() user: any) {
    return this.billingService.getInvoices(user.tenantId);
  }

  // ==========================================================================
  // PAYMENT RECONCILIATION
  // ==========================================================================

  @Get('reconciliation')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get payment reconciliation data' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getReconciliation(
    @CurrentUser() user: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.paymentService.getReconciliation(user.tenantId, startDate, endDate);
  }

  @Post('reconciliation/match')
  @RequirePermissions('sales.manage')
  @ApiOperation({ summary: 'Manually match transaction' })
  @HttpCode(HttpStatus.OK)
  async manualMatch(
    @CurrentUser() user: any,
    @Body() body: { transactionId: string; invoiceId: string },
  ) {
    return this.paymentService.manualMatch(user.tenantId, body.transactionId, body.invoiceId);
  }

  // ==========================================================================
  // DASHBOARD
  // ==========================================================================

  @Get('stats')
  @RequirePermissions('sales.view')
  @ApiOperation({ summary: 'Get payment statistics' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getStats(
    @CurrentUser() user: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.paymentService.getStats(user.tenantId, startDate, endDate);
  }
}