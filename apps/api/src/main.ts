import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger, VersioningType } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import * as helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './core/filters/http-exception.filter';
import { TransformInterceptor } from './core/interceptors/transform.interceptor';
import { LoggingInterceptor } from './core/interceptors/logging.interceptor';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log', 'debug', 'verbose'],
    cors: false, // We handle CORS via config
  });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('APP_PORT', 4000);
  const environment = configService.get<string>('APP_ENV', 'development');

  // ========================================================================
  // GLOBAL MIDDLEWARE
  // ========================================================================

  // Security headers
  app.use(
    helmet.default({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: ["'self'", 'https://api.intelliwave.app'],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );

  // Compression
  app.use(compression());

  // Cookie parser
  app.use(cookieParser());

  // Request logging
  if (environment !== 'production') {
    app.use(morgan('dev'));
  } else {
    app.use(morgan('combined'));
  }

  // ========================================================================
  // CORS CONFIGURATION
  // ========================================================================

  app.enableCors({
    origin: configService
      .get<string>('CORS_ORIGINS', 'http://localhost:3000')
      .split(','),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Tenant-ID',
      'X-Request-ID',
      'X-Correlation-ID',
    ],
    credentials: true,
    maxAge: 86400,
  });

  // ========================================================================
  // API VERSIONING
  // ========================================================================

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  // ========================================================================
  // GLOBAL PIPES
  // ========================================================================

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
      validateCustomDecorators: true,
    }),
  );

  // ========================================================================
  // GLOBAL INTERCEPTORS
  // ========================================================================

  app.useGlobalInterceptors(
    new TransformInterceptor(),
    new LoggingInterceptor(),
  );

  // ========================================================================
  // GLOBAL FILTERS
  // ========================================================================

  app.useGlobalFilters(new HttpExceptionFilter());

  // ========================================================================
  // SWAGGER DOCUMENTATION
  // ========================================================================

  if (environment !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('IntelliWaveStockApp API')
      .setDescription(
        'Enterprise SaaS ERP + AI Platform - Complete API Documentation',
      )
      .setVersion('1.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          name: 'JWT',
          description: 'Enter JWT token',
          in: 'header',
        },
        'JWT-auth',
      )
      .addApiKey(
        {
          type: 'apiKey',
          name: 'X-Tenant-ID',
          in: 'header',
          description: 'Tenant ID for multi-tenant access',
        },
        'tenant-id',
      )
      .addServer('http://localhost:4000', 'Local Development')
      .addServer('https://api.intelliwave.app', 'Production')
      .addTag('Auth', 'Authentication & Authorization')
      .addTag('Tenants', 'Multi-tenant Management')
      .addTag('Organizations', 'Organization Management')
      .addTag('Users', 'User Management')
      .addTag('Inventory', 'Inventory & Stock Management')
      .addTag('POS', 'Point of Sale')
      .addTag('CRM', 'Customer Relationship Management')
      .addTag('Accounting', 'Accounting & Finance')
      .addTag('HRM', 'Human Resource Management')
      .addTag('Procurement', 'Procurement & Suppliers')
      .addTag('Payments', 'Payment Processing')
      .addTag('AI', 'AI Copilot & Intelligence')
      .addTag('E-Commerce', 'Online Store & Orders')
      .addTag('Analytics', 'Analytics & Reports')
      .addTag('Webhooks', 'Webhook Management')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document, {
      customSiteTitle: 'IntelliWaveStockApp API Docs',
      customfavIcon: 'https://intelliwave.app/favicon.ico',
      customJs: [
        'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui-bundle.min.js',
      ],
      customCssUrl: [
        'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui.min.css',
      ],
    });
  }

  // ========================================================================
  // START SERVER
  // ========================================================================

  await app.listen(port, '0.0.0.0');

  logger.log(`🚀 Application is running on: http://localhost:${port}`);
  logger.log(`📚 API Documentation: http://localhost:${port}/docs`);
  logger.log(`🌍 Environment: ${environment}`);
  logger.log(`🏢 Multi-tenant SaaS platform ready`);
}

bootstrap().catch((error) => {
  console.error('Failed to start application:', error);
  process.exit(1);
});
