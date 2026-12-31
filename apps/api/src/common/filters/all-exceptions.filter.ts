import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

interface ErrorPayload {
  statusCode: number;
  error: string;
  code: string;
  message: string;
  details: unknown[];
  timestamp: string;
  path: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal Server Error';
    let code = 'INTERNAL_ERROR';
    let message = 'Ocorreu um erro interno inesperado.';
    let details: unknown[] = [];

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const res = exception.getResponse();

      if (typeof res === 'string') {
        message = res;
        error = exception.name;
      } else if (typeof res === 'object' && res !== null) {
        const body = res as Record<string, unknown>;
        error = typeof body['error'] === 'string' ? body['error'] : exception.name;
        code = typeof body['code'] === 'string' ? body['code'] : `HTTP_${statusCode}`;

        if (Array.isArray(body['message'])) {
          message = 'Erro de validação nos dados enviados.';
          details = body['message'];
        } else if (typeof body['message'] === 'string') {
          message = body['message'];
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(`Unhandled exception on ${request.method} ${request.url}`, exception.stack);
    } else {
      this.logger.error(`Unknown exception on ${request.method} ${request.url}`);
    }

    const payload: ErrorPayload = {
      statusCode,
      error,
      code,
      message,
      details,
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    response.status(statusCode).json(payload);
  }
}
