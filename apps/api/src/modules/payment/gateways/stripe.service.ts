import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@shared/database/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import Stripe from 'stripe';
import { TransactionStatus } from '@prisma/client';

@Injectable()
export class StripeService {
  private readonly stripe: Stripe;
  private readonly logger = new Logger(StripeService.name);
  private readonly webhookSecret: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    const secretKey = this.configService.get<string>('payment.stripe.secretKey', '');
    this.webhookSecret = this.configService.get<string>('payment.stripe.webhookSecret', '');

    if (secretKey) {
      this.stripe = new Stripe(secretKey, {
        apiVersion: '2024-06-20',
        typescript: true,
      });
    }
  }

  async createPaymentIntent(tenantId: string, body: {
    amount: number;
    currency?: string;
    description?: string;
    metadata?: any;
  }) {
    if (!this.stripe) throw new BadRequestException('Stripe is not configured.');

    try {
      const paymentIntent = await this.stripe.paymentIntents.create({
        amount: Math.round(body.amount * 100), // Convert to cents
        currency: (body.currency || 'kes').toLowerCase(),
        description: body.description,
        metadata: {
          tenantId,
          ...body.metadata,
        },
      });

      // Store transaction
      await this.prisma.transaction.create({
        data: {
          tenantId,
          gateway: 'STRIPE',
          gatewayTransactionId: paymentIntent.id,
          amount: body.amount,
          currency: body.currency || 'KES',
          status: TransactionStatus.INITIATED,
          rawResponse: paymentIntent as any,
        },
      });

      return {
        clientSecret: paymentIntent.client_secret,
        paymentIntentId: paymentIntent.id,
        amount: body.amount,
        currency: body.currency || 'KES',
      };
    } catch (error: any) {
      this.logger.error('Stripe payment intent failed:', error);
      throw new BadRequestException(error.message || 'Failed to create payment intent.');
    }
  }

  async createCheckoutSession(tenantId: string, body: {
    items: { name: string; amount: number; quantity: number }[];
    successUrl?: string;
    cancelUrl?: string;
    customerEmail?: string;
  }) {
    if (!this.stripe) throw new BadRequestException('Stripe is not configured.');

    try {
      const session = await this.stripe.checkout.sessions.create({
        payment_method_types: ['card', 'mobile_money'],
        line_items: body.items.map((item) => ({
          price_data: {
            currency: 'kes',
            product_data: { name: item.name },
            unit_amount: Math.round(item.amount * 100),
          },
          quantity: item.quantity,
        })),
        mode: 'payment',
        success_url: body.successUrl || 'https://app.intelliwave.app/payment/success?session_id={CHECKOUT_SESSION_ID}',
        cancel_url: body.cancelUrl || 'https://app.intelliwave.app/payment/cancel',
        customer_email: body.customerEmail,
        metadata: { tenantId },
      });

      return {
        sessionId: session.id,
        url: session.url,
        amount: body.items.reduce((sum, item) => sum + item.amount * item.quantity, 0),
      };
    } catch (error: any) {
      this.logger.error('Stripe checkout session failed:', error);
      throw new BadRequestException(error.message || 'Failed to create checkout session.');
    }
  }

  async handleWebhook(rawBody: any, signature: string) {
    if (!this.stripe) {
      this.logger.warn('Stripe webhook received but Stripe is not configured.');
      return { received: true };
    }

    let event: Stripe.Event;

    try {
      event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        this.webhookSecret,
      );
    } catch (error: any) {
      this.logger.error('Stripe webhook signature verification failed:', error);
      throw new BadRequestException('Invalid webhook signature.');
    }

    this.logger.log(`Stripe webhook: ${event.type}`);

    switch (event.type) {
      case 'payment_intent.succeeded':
        await this.handlePaymentSuccess(event.data.object as Stripe.PaymentIntent);
        break;
      case 'payment_intent.payment_failed':
        await this.handlePaymentFailure(event.data.object as Stripe.PaymentIntent);
        break;
      case 'checkout.session.completed':
        await this.handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;
      case 'charge.refunded':
        await this.handleRefund(event.data.object as Stripe.Charge);
        break;
    }

    return { received: true };
  }

  private async handlePaymentSuccess(paymentIntent: Stripe.PaymentIntent) {
    const tenantId = paymentIntent.metadata?.tenantId || '';

    await this.prisma.transaction.updateMany({
      where: { gatewayTransactionId: paymentIntent.id },
      data: {
        status: TransactionStatus.COMPLETED,
        gatewayTransactionId: paymentIntent.id,
        resultDescription: 'Payment successful',
        rawCallback: paymentIntent as any,
        completedAt: new Date(),
      },
    });

    if (tenantId) {
      this.eventEmitter.emit('payment.stripe.completed', {
        tenantId,
        paymentIntentId: paymentIntent.id,
        amount: paymentIntent.amount / 100,
        currency: paymentIntent.currency,
      });
    }
  }

  private async handlePaymentFailure(paymentIntent: Stripe.PaymentIntent) {
    await this.prisma.transaction.updateMany({
      where: { gatewayTransactionId: paymentIntent.id },
      data: {
        status: TransactionStatus.FAILED,
        resultDescription: paymentIntent.last_payment_error?.message || 'Payment failed',
        rawCallback: paymentIntent as any,
      },
    });
  }

  private async handleCheckoutCompleted(session: Stripe.Checkout.Session) {
    const tenantId = session.metadata?.tenantId || '';

    if (session.payment_intent) {
      await this.prisma.transaction.updateMany({
        where: { gatewayTransactionId: session.payment_intent as string },
        data: {
          status: TransactionStatus.COMPLETED,
          resultDescription: 'Checkout completed',
          completedAt: new Date(),
        },
      });
    }
  }

  private async handleRefund(charge: Stripe.Charge) {
    if (charge.payment_intent) {
      await this.prisma.transaction.create({
        data: {
          tenantId: charge.metadata?.tenantId || '',
          gateway: 'STRIPE',
          gatewayTransactionId: charge.id,
          amount: charge.amount_refunded / 100,
          currency: (charge.currency || 'kes').toUpperCase(),
          status: TransactionStatus.REVERSED,
          resultDescription: `Refunded: ${charge.refunds?.data?.[0]?.reason || 'N/A'}`,
        },
      });
    }
  }

  async getPaymentStatus(tenantId: string, paymentIntentId: string) {
    if (!this.stripe) throw new BadRequestException('Stripe is not configured.');

    try {
      const paymentIntent = await this.stripe.paymentIntents.retrieve(paymentIntentId);
      return {
        id: paymentIntent.id,
        status: paymentIntent.status,
        amount: paymentIntent.amount / 100,
        currency: paymentIntent.currency,
      };
    } catch (error: any) {
      throw new BadRequestException('Failed to retrieve payment status.');
    }
  }

  async refund(tenantId: string, paymentIntentId: string, amount?: number) {
    if (!this.stripe) throw new BadRequestException('Stripe is not configured.');

    try {
      const refund = await this.stripe.refunds.create({
        payment_intent: paymentIntentId,
        amount: amount ? Math.round(amount * 100) : undefined,
        metadata: { tenantId },
      });

      await this.prisma.transaction.create({
        data: {
          tenantId,
          gateway: 'STRIPE',
          gatewayTransactionId: refund.id,
          amount: refund.amount / 100,
          currency: (refund.currency || 'kes').toUpperCase(),
          status: TransactionStatus.REVERSED,
          resultDescription: 'Refund processed',
          rawResponse: refund as any,
        },
      });

      return {
        refundId: refund.id,
        amount: refund.amount / 100,
        status: refund.status,
      };
    } catch (error: any) {
      throw new BadRequestException(error.message || 'Refund failed.');
    }
  }
}