/**
 * @file main.ts
 * @description Punto de entrada principal (Bootstrap) de la aplicación NestJS Backend.
 * Optimizado para despliegue en Microsoft Azure (App Service / Containers) y ejecución local.
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module.js';
import {
  buildAllowedCorsOrigins,
  createRateLimiterMiddleware,
  isCorsOriginAllowed,
  securityHeadersMiddleware,
} from './common/security/http-hardening.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const expressApp = app.getHttpAdapter().getInstance();
  if (typeof expressApp?.disable === 'function') {
    expressApp.disable('x-powered-by');
  }

  // Cabeceras defensivas HTTP (equivalente ligero a Helmet sin dependencias extra)
  app.use(securityHeadersMiddleware);

  // Middleware para normalizar prefijo /api: permite que las solicitudes funcionen
  // tanto si el cliente apunta a '/api/recurso' como a '/recurso'.
  app.use((req: any, _res: any, next: () => void) => {
    if (req.url.startsWith('/api/')) {
      req.url = req.url.replace(/^\/api/, '');
    } else if (req.url === '/api') {
      req.url = '/';
    }
    next();
  });

  // Límite amplio de 50 MB restringido exclusivamente a restauración de backups JSON
  app.use('/users-security/backups/restore-upload', json({ limit: '50mb' }));
  // Límite para fotografías de vestidor virtual (Try-On IA)
  app.use('/virtual-fitting/try-on-photo', json({ limit: '10mb' }));
  // Límite global acotado para mitigar agotamiento de memoria / DoS
  app.use(json({ limit: '2mb' }));
  app.use(urlencoded({ limit: '2mb', extended: true }));

  // Rate limiting en rutas sensibles de autenticación, pagos SaaS, registro y Try-On IA
  app.use(
    createRateLimiterMiddleware([
      { name: 'auth-login', pathPattern: /^\/(?:auth|saas\/auth)\/login\/?$/, method: 'POST', maxRequests: 20, windowMs: 60_000 },
      { name: 'auth-password', pathPattern: /^\/auth\/password\/(?:forgot|reset)\/?$/, method: 'POST', maxRequests: 10, windowMs: 60_000 },
      { name: 'company-register', pathPattern: /^\/users-security\/company\/register\/?$/, method: 'POST', maxRequests: 10, windowMs: 60_000 },
      { name: 'saas-checkout', pathPattern: /^\/sales-billing\/saas\//, method: 'POST', maxRequests: 15, windowMs: 60_000 },
      { name: 'try-on-photo', pathPattern: /^\/virtual-fitting\/try-on-photo\/?$/, method: 'POST', maxRequests: 15, windowMs: 60_000 },
    ]),
  );

  // Allowlist explícita de CORS (CORS_ORIGINS y FRONTEND_URL; localhost permitido fuera de producción)
  const allowedOrigins = buildAllowedCorsOrigins();
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (isCorsOriginAllowed(origin, allowedOrigins)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
  });

  // Pipe global de validación e inferencia de tipos para DTOs
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  const port = process.env.PORT ?? 3000;
  await app.listen(port, '0.0.0.0');
  Logger.log(`Dressly Store API running on http://localhost:${port}`, 'Bootstrap');
}

bootstrap();
