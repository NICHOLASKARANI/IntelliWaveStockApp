import { Injectable, CanActivate, ExecutionContext, BadRequestException } from '@nestjs/common';

@Injectable()
export class SqlInjectionGuard implements CanActivate {
  private readonly sqlInjectionPatterns = [
    /(\bUNION\b.*\bSELECT\b)/i,
    /(\bSELECT\b.*\bFROM\b)/i,
    /(\bINSERT\b.*\bINTO\b)/i,
    /(\bUPDATE\b.*\bSET\b)/i,
    /(\bDELETE\b.*\bFROM\b)/i,
    /(\bDROP\b.*\bTABLE\b)/i,
    /(\bALTER\b.*\bTABLE\b)/i,
    /(\bCREATE\b.*\bTABLE\b)/i,
    /(\bEXEC\b.*\bxp_\b)/i,
    /(\bEXECUTE\b.*\bIMMEDIATE\b)/i,
    /(';\s*(DROP|ALTER|CREATE|INSERT|UPDATE|DELETE))/i,
    /(--)/,
    /(\bOR\b.*=.*\bOR\b)/i,
    /(\bAND\b.*=.*\bAND\b)/i,
    /(\bWAITFOR\b.*\bDELAY\b)/i,
    /(\bSLEEP\b\()/i,
    /(\bBENCHMARK\b\()/i,
  ];

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    // Check query parameters
    if (request.query) {
      this.checkObject(request.query, 'query parameter');
    }

    // Check body
    if (request.body) {
      this.checkObject(request.body, 'request body');
    }

    // Check URL params
    if (request.params) {
      this.checkObject(request.params, 'URL parameter');
    }

    // Check headers (specific ones)
    const headersToCheck = ['user-agent', 'referer', 'x-forwarded-for'];
    for (const header of headersToCheck) {
      const value = request.headers[header];
      if (value && typeof value === 'string') {
        this.checkValue(value, `header ${header}`);
      }
    }

    return true;
  }

  private checkObject(obj: any, source: string) {
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string') {
        this.checkValue(value, `${source} '${key}'`);
      } else if (typeof value === 'object' && value !== null) {
        this.checkObject(value, `${source} '${key}'`);
      }
    }
  }

  private checkValue(value: string, source: string) {
    for (const pattern of this.sqlInjectionPatterns) {
      if (pattern.test(value)) {
        throw new BadRequestException(
          `Potential SQL injection detected in ${source}.`,
        );
      }
    }
  }
}