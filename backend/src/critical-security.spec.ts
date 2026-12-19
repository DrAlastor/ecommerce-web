import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import bcrypt from 'bcrypt';
import { tenantStorage } from './common/tenant/tenant-context.js';
import { CompanyController } from './modules/users-security/use-cases/CU07-gestionar-empresas/company.controller.js';
import { NotificationsController } from './modules/notifications/notifications.controller.js';
import { NotificationsService } from './modules/notifications/notifications.service.js';
import { SaasAuthService } from './modules/saas/use-cases/saas-auth/saas-auth.service.js';
import { PaymentBillingService } from './modules/sales-billing/use-cases/CU26-procesar-pagos-facturacion/payment-billing.service.js';
import { ReturnsService } from './modules/sales-billing/use-cases/CU28-gestionar-devoluciones/returns.service.js';
import { BackupService } from './modules/users-security/use-cases/CU09-gestionar-backups-restore/backup.service.js';

describe('Critical security fixes (SEC-01, SEC-02, SEC-04)', () => {
  it('SEC-01: blocks cross-tenant GET/PUT in CompanyController', () => {
    const companyService = {
      getCompanyInfo: vi.fn().mockResolvedValue({}),
      updateCompany: vi.fn().mockResolvedValue({}),
      listAllCompanies: vi.fn().mockResolvedValue([]),
      registerCompany: vi.fn(),
    };
    const controller = new CompanyController(companyService as any);

    tenantStorage.run({ tenantId: 'dressly' }, () => {
      expect(() => controller.getCompany('urbanly', { user: { id_usuario: 2 } }, '127.0.0.1')).toThrow(
        ForbiddenException,
      );
      expect(() =>
        controller.updateCompany({} as any, 'urbanly', { user: { id_usuario: 2 } }, '127.0.0.1'),
      ).toThrow(ForbiddenException);
      expect(() =>
        controller.updateCompany(
          { codigo_empresa: 'aura-sport' } as any,
          undefined,
          { user: { id_usuario: 2 } },
          '127.0.0.1',
        ),
      ).toThrow(ForbiddenException);

      controller.getCompany('dressly', { user: { id_usuario: 2 } }, '127.0.0.1');
      expect(companyService.getCompanyInfo).toHaveBeenCalledWith('dressly', 2, '127.0.0.1');
    });
  });

  it('SEC-02: binds device token to authenticated user and tenant, and never broadcasts private push', async () => {
    const service = new NotificationsService();
    const registerSpy = vi.spyOn(service, 'registerDeviceToken').mockReturnValue({ success: true, total: 1 });
    const controller = new NotificationsController(service);

    tenantStorage.run({ tenantId: 'urbanly' }, () => {
      controller.registerToken(
        { token: 'fcm-123', platform: 'android', id_usuario: 999, tenant: 'dressly' },
        { user: { id_usuario: 7 } },
      );
    });

    expect(registerSpy).toHaveBeenCalledWith(
      expect.objectContaining({ token: 'fcm-123', id_usuario: 7, tenant: 'urbanly' }),
    );

    const sendSpy = vi.spyOn(service, 'sendPushToToken').mockResolvedValue(true);
    (service as any).deviceTokens.set('other-user-token', {
      token: 'other-user-token',
      platform: 'android',
      id_usuario: 55,
      tenant: 'dressly',
      updatedAt: new Date().toISOString(),
    });
    const sent = await service.sendPushToUser(7, { title: 'Pedido', body: 'Privado' });
    expect(sent).toBe(0);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('SEC-04: rejects password bypass, fails closed without DB user, and rejects non-SUPER_ADMIN JWTs', async () => {
    const differentHash = await bcrypt.hash('DifferentStrongPassword!2026', 10);
    const jwtService = {
      sign: vi.fn(),
      verify: vi.fn().mockReturnValue({ email: 'superadmin@fashionstore.com', role: 'Cliente' }),
    };
    const saasDb = {
      findMasterUserByEmail: vi.fn().mockResolvedValue({
        id: 1,
        nombre: 'Super',
        apellido: 'Admin',
        email: 'superadmin@fashionstore.com',
        passwordHash: differentHash,
        rolGlobal: 'SUPER_ADMIN',
        activo: true,
      }),
    };
    const bitacoraService = { logAction: vi.fn() };
    const saasAuth = new SaasAuthService(jwtService as any, saasDb as any, bitacoraService as any);

    await expect(
      saasAuth.login({ email: 'superadmin@fashionstore.com', password: 'Admin123*' }),
    ).rejects.toThrow(UnauthorizedException);

    // Fail-closed: si PostgreSQL SaaS no devuelve usuario, no existe respaldo local
    saasDb.findMasterUserByEmail.mockResolvedValueOnce(null);
    await expect(
      saasAuth.login({ email: 'superadmin@fashionstore.com', password: 'Admin123*' }),
    ).rejects.toThrow(UnauthorizedException);

    await expect(saasAuth.validateToken('tenant-token')).rejects.toThrow(UnauthorizedException);
  });

  it('SEC-08: BackupService rejects unknown tables and invalid row structures', async () => {
    const prisma = { $transaction: vi.fn() };
    const service = new BackupService(prisma as any, {} as any, {} as any);

    await expect(
      (service as any).restoreDatabase({ tables: { unknown_table: [] } }, 'test.json', 1, '127.0.0.1'),
    ).rejects.toThrow(/tablas no reconocidas/i);

    await expect(
      (service as any).restoreDatabase({ tables: { ciudad: 'invalid' } }, 'test.json', 1, '127.0.0.1'),
    ).rejects.toThrow(/Formato de registros inválido/i);

    await expect(
      (service as any).restoreDatabase(
        {
          metadata: { checksum_sha256: '0'.repeat(64) },
          tables: { ciudad: [] },
        },
        'tampered.json',
        1,
        '127.0.0.1',
      ),
    ).rejects.toThrow(/SHA-256/i);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('SEC-11: blocks customer from reading other customer invoice or staff return endpoints', async () => {
    const paymentService = new PaymentBillingService(
      {
        venta: {
          findUnique: vi.fn().mockResolvedValue({ id_venta: 10, id_cliente: 99, subtotal: 100, descuento: 0, pago: [], detalle_venta: [] }),
        },
      } as any,
      {} as any,
    );

    await expect(
      paymentService.getInvoice(10, { id_usuario: 7, id_rol: 2, rol: 'Cliente' }),
    ).rejects.toThrow(ForbiddenException);

    const returnsService = new ReturnsService({} as any, {} as any);
    const customer = { id_usuario: 7, id_rol: 2, rol: 'Cliente' };

    await expect(returnsService.getAllReturns({} as any, customer)).rejects.toThrow(ForbiddenException);
    await expect(returnsService.lookupSaleForReturn('FAC-1', customer)).rejects.toThrow(ForbiddenException);
    await expect(returnsService.updateReturnStatus(1, { estado: 'procesada' } as any, customer)).rejects.toThrow(
      ForbiddenException,
    );
  });
});
