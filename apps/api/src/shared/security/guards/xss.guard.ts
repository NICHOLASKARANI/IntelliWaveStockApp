import { Injectable, CanActivate, ExecutionContext, BadRequestException } from '@nestjs/common';

@Injectable()
export class XssGuard implements CanActivate {
  private readonly xssPatterns = [
    /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
    /javascript\s*:/gi,
    /on\w+\s*=/gi,
    /<iframe\b/gi,
    /<object\b/gi,
    /<embed\b/gi,
    /<link\b/gi,
    /<meta\b/gi,
    /expression\s*\(/gi,
    /url\s*\(/gi,
    /data\s*:/gi,
    /vbscript\s*:/gi,
    /<svg\b/gi,
    /<img[^>]+onerror\s*=/gi,
    /&#x[0-9a-f]+;/gi,
  ];

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    if (request.body) {
      this.sanitizeObject(request.body, 'request body');
    }

    if (request.query) {
      this.sanitizeObject(request.query, 'query parameter');
    }

    return true;
  }

  private sanitizeObject(obj: any, source: string) {
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string') {
        this.checkForXss(value, `${source} '${key}'`);
        // Sanitize the value
        obj[key] = this.sanitizeString(value);
      } else if (typeof value === 'object' && value !== null) {
        this.sanitizeObject(value, `${source} '${key}'`);
      }
    }
  }

  private checkForXss(value: string, source: string) {
    for (const pattern of this.xssPatterns) {
      if (pattern.test(value)) {
        throw new BadRequestException(
          `Potential XSS attack detected in ${source}.`,
        );
      }
    }
  }

  private sanitizeString(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;')
      .replace(/\//g, '&#x2F;');
  }
}