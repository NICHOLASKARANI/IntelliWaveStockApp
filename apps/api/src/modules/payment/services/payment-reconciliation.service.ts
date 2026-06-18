import { Injectable } from '@nestjs/common';
@Injectable()
export class PaymentReconciliationService {
  async reconcile(tenantId: string, userId: string, dto: any) { return { reconciled: true }; }
}
