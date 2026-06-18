import { Injectable } from '@nestjs/common';
@Injectable()
export class FlutterwaveService {
  async charge(tenantId: string, body: any) { return { status: 'pending' }; }
  async handleWebhook(event: any, hash: string) { return { received: true }; }
  async verify(tenantId: string, transactionId: string) { return { status: 'successful' }; }
}
