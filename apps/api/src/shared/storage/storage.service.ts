import { Injectable, Logger } from '@nestjs/common';
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  async upload(path: string, buffer: Buffer, mimeType: string, isPublic: boolean = false): Promise<string> {
    return 'https://cdn.intelliwave.app/' + path;
  }
}
