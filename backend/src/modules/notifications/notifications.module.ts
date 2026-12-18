/**
 * @file notifications.module.ts
 * @description Módulo de notificaciones push para FashionStore.
 */

import { Module, Global } from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';
import { NotificationsController } from './notifications.controller.js';
import { SaasModule } from '../saas/saas.module.js';
import { AuthModule } from '../users-security/auth/auth.module.js';

@Global()
@Module({
  imports: [SaasModule, AuthModule],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}

