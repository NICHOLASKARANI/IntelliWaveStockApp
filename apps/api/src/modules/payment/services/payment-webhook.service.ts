import { Injectable } from '@nestjs/common';
@Injectable()
export class PaymentWebhookService {
  async process(tenantId: string, data: any) { return { processed: true }; }
}
