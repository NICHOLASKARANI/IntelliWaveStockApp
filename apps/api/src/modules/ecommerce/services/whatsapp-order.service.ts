import { Injectable } from '@nestjs/common';
@Injectable()
export class WhatsAppOrderService {
  async setup(tenantId: string, body: any) { return { configured: true }; }
  async getConfig(tenantId: string) { return { phoneNumber: '' }; }
  async handleWebhook(body: any) { return { received: true }; }
  async verifyWebhook(mode: string, token: string, challenge: string) { return challenge; }
}
