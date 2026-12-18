/**
 * @file notifications.controller.ts
 * @description Controlador protegido para registro de tokens de dispositivos y despacho de notificaciones push.
 */

import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../users-security/shared/guards/jwt-auth.guard.js';
import { SaasSuperAdminGuard } from '../saas/guards/saas-superadmin.guard.js';
import { getTenantId } from '../../common/tenant/tenant-context.js';
import { NotificationsService, DeviceTokenRecord, PushNotificationPayload } from './notifications.service.js';
import { RegisterDeviceTokenDto, TestPushDto } from './dto/notifications.dto.js';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('device-token')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  registerToken(@Body() body: RegisterDeviceTokenDto, @Req() req: { user: { id_usuario: number } }) {
    const record: DeviceTokenRecord = {
      token: body.token.trim(),
      platform: (body.platform || 'android').trim().toLowerCase(),
      id_usuario: req.user.id_usuario,
      tenant: getTenantId(),
      updatedAt: new Date().toISOString(),
    };

    return this.notificationsService.registerDeviceToken(record);
  }

  @Get('device-tokens')
  @UseGuards(SaasSuperAdminGuard)
  getTokens() {
    return {
      tokens: this.notificationsService.getTokens(),
    };
  }

  @Post('test-push')
  @UseGuards(SaasSuperAdminGuard)
  @HttpCode(HttpStatus.OK)
  async testPush(@Body() body: TestPushDto) {
    const payload: PushNotificationPayload = {
      title: body.title || 'Notificación de FashionStore',
      body: body.body || 'Tu compra ha sido procesada con éxito. Gracias por elegirnos.',
      data: {
        timestamp: new Date().toISOString(),
        type: 'test_notification',
      },
    };

    if (body.token) {
      const ok = await this.notificationsService.sendPushToToken(body.token, payload);
      return { success: ok, mode: 'token', sentTo: body.token };
    }

    if (body.id_usuario) {
      const count = await this.notificationsService.sendPushToUser(body.id_usuario, payload);
      return { success: count > 0, count, mode: 'user', id_usuario: body.id_usuario };
    }

    const count = await this.notificationsService.broadcastPush(payload);
    return { success: count > 0, count, mode: 'broadcast' };
  }
}
