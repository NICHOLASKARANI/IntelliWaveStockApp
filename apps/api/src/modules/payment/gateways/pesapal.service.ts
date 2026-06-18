import { Injectable } from '@nestjs/common';
@Injectable()
export class PesapalService {
  async createOrder(tenantId: string, body: any) { return { orderTrackingId: 'test' }; }
  async handleCallback(query: any) { return { status: 'completed' }; }
  async handleIpn(ipn: any) { return { received: true }; }
  async getOrderStatus(tenantId: string, orderTrackingId: string) { return { status: 'completed' }; }
}
