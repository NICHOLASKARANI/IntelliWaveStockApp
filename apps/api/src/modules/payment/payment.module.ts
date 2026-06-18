import { Module } from '@nestjs/common';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';
import { MpesaService } from './gateways/mpesa.service';
import { StripeService } from './gateways/stripe.service';
import { FlutterwaveService } from './gateways/flutterwave.service';
import { PesapalService } from './gateways/pesapal.service';
import { AirtelMoneyService } from './gateways/airtel-money.service';
import { PaymentWebhookService } from './services/payment-webhook.service';
import { PaymentReconciliationService } from './services/payment-reconciliation.service';
import { SubscriptionBillingService } from './services/subscription-billing.service';

@Module({
  controllers: [PaymentController],
  providers: [
    PaymentService,
    MpesaService,
    StripeService,
    FlutterwaveService,
    PesapalService,
    AirtelMoneyService,
    PaymentWebhookService,
    PaymentReconciliationService,
    SubscriptionBillingService,
  ],
  exports: [
    PaymentService,
    MpesaService,
    StripeService,
    SubscriptionBillingService,
  ],
})
export class PaymentModule {}