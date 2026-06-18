import { Injectable } from '@nestjs/common';
@Injectable()
export class ReceiptService {
  async getReceipt(tenantId: string, saleId: string) { return { saleId }; }
  async printReceipt(tenantId: string, saleId: string) { return { printed: true }; }
  async emailReceipt(tenantId: string, saleId: string, email: string) { return { sent: true }; }
  async smsReceipt(tenantId: string, saleId: string, phone: string) { return { sent: true }; }
}
