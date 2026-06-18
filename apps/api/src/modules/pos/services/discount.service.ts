import { Injectable } from '@nestjs/common';
@Injectable()
export class DiscountService {
  async apply(tenantId: string, saleId: string, dto: any) { return { applied: true }; }
}
