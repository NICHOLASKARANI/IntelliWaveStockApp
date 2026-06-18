import { SetMetadata } from '@nestjs/common';

export const AUDIT_LOG_KEY = 'auditLog';
export const AuditLog = (action: string, entity?: string) =>
  SetMetadata(AUDIT_LOG_KEY, { action, entity });