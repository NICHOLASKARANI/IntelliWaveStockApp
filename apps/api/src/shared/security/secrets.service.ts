import { Injectable } from '@nestjs/common';
@Injectable()
export class SecretsService {
  async get(key: string): Promise<string> { return ''; }
}
