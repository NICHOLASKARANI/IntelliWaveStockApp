import { Injectable } from '@nestjs/common';
@Injectable()
export class AirtelMoneyService {
  async charge(tenantId: string, body: any) { return { status: 'pending' }; }
}
