import { Injectable } from '@nestjs/common';
@Injectable()
export class PaymentProcessorService {
  async processMpesaPayment(data: any) { return { CheckoutRequestID: 'test', MerchantRequestID: 'test' }; }
  async processStripePayment(data: any) { return { clientSecret: 'test' }; }
}
