import { Global, Module } from '@nestjs/common';
import { PrismaService } from './database/prisma.service';
import { RedisService } from './cache/redis.service';
import { OpenSearchService } from './search/opensearch.service';
import { StorageService } from './storage/storage.service';
import { EncryptionService } from './security/encryption.service';
import { HashService } from './security/hash.service';

@Global()
@Module({
  providers: [
    PrismaService,
    RedisService,
    OpenSearchService,
    StorageService,
    EncryptionService,
    HashService,
  ],
  exports: [
    PrismaService,
    RedisService,
    OpenSearchService,
    StorageService,
    EncryptionService,
    HashService,
  ],
})
export class SharedModule {}