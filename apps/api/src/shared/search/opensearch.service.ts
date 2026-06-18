import { Injectable, Logger } from '@nestjs/common';
@Injectable()
export class OpenSearchService {
  private readonly logger = new Logger(OpenSearchService.name);
  async index(index: string, id: string, data: any) {}
  async update(index: string, id: string, data: any) {}
  async delete(index: string, id: string) {}
  async search(index: string, query: any) { return { hits: [] }; }
}
