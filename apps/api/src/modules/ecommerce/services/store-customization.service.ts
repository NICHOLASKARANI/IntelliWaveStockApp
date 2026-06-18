import { Injectable } from '@nestjs/common';
@Injectable()
export class StoreCustomizationService {
  async getTheme(tenantId: string, storeId: string) { return {}; }
  async updateTheme(tenantId: string, storeId: string, theme: any) { return { updated: true }; }
  async uploadLogo(tenantId: string, storeId: string, file: any) { return { url: '' }; }
  async uploadBanner(tenantId: string, storeId: string, file: any) { return { url: '' }; }
}
