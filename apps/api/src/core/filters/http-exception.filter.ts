import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status = exception.getStatus();
    const exceptionResponse = exception.getResponse() as any;

    response.status(status).json({
      success: false,
      error: {
        statusCode: status,
        message: typeof exceptionResponse === 'string' ? exceptionResponse : exceptionResponse?.message || exception.message,
        error: exceptionResponse?.error || HttpStatus[status],
        timestamp: new Date().toISOString(),
        path: request.url,
        requestId: request.headers['x-request-id'] || '',
      },
    });
  }
}
