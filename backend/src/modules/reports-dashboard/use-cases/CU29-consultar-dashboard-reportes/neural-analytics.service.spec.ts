import { describe, it, expect, vi, afterEach } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { tenantStorage } from '../../../../common/tenant/tenant-context.js';
import { NeuralAnalyticsService } from './neural-analytics.service.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CU29 - NeuralAnalyticsService (Orquestación PyTorch + ml_model_run)', () => {
  it('devuelve NOT_TRAINED honesto cuando aún no hay corridas guardadas', async () => {
    const prisma = {
      ml_model_run: { findFirst: vi.fn().mockResolvedValue(null) },
    };
    const svc = new NeuralAnalyticsService(prisma as any);

    const demand = await svc.getDemandForecasting();
    const customers = await svc.getRfmCustomerSegmentation();
    const anomalies = await svc.getAnomalyDetection();

    expect(demand.status).toBe('NOT_TRAINED');
    expect(customers.status).toBe('NOT_TRAINED');
    expect(anomalies.status).toBe('NOT_TRAINED');
  });

  it('persiste corridas reales devueltas por ml-service en ml_model_run', async () => {
    const createMock = vi.fn().mockImplementation(async ({ data }) => ({
      ...data,
      trained_at: new Date('2026-12-19T05:00:00Z'),
    }));
    const prisma = {
      venta: { findMany: vi.fn().mockResolvedValue([]) },
      inventario_sucursal: { findMany: vi.fn().mockResolvedValue([]) },
      cliente: { findMany: vi.fn().mockResolvedValue([]) },
      ml_model_run: { create: createMock },
    };
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        model_type: 'ANOMALY_AE',
        status: 'INSUFFICIENT_DATA',
        reason: 'Sin ventas suficientes',
        min_required: 12,
        engine: 'PyTorch CPU + NumPy',
        sample_count: 0,
        metrics: {},
        result: {},
        weights_summary: {},
      }),
    } as Response);

    const svc = new NeuralAnalyticsService(prisma as any);
    const out = await tenantStorage.run({ tenantId: 'auronhouse' }, () =>
      svc.trainModels({ models: ['ANOMALY_AE'], userId: 1 }),
    );

    expect(createMock).toHaveBeenCalledTimes(1);
    expect(out.runs.ANOMALY_AE?.status).toBe('INSUFFICIENT_DATA');
    expect(out.tenant).toBe('auronhouse');
  });

  it('lanza ServiceUnavailableException si ml-service no responde (sin inventar datos)', async () => {
    const prisma = {
      venta: { findMany: vi.fn().mockResolvedValue([]) },
      ml_model_run: { create: vi.fn() },
    };
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const svc = new NeuralAnalyticsService(prisma as any);

    await expect(
      tenantStorage.run({ tenantId: 'dressly' }, () =>
        svc.trainModels({ models: ['ANOMALY_AE'] }),
      ),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(prisma.ml_model_run.create).not.toHaveBeenCalled();
  });

  it('Monte Carlo devuelve INSUFFICIENT_DATA con menos de 5 ventas reales', async () => {
    const prisma = {
      venta: { findMany: vi.fn().mockResolvedValue([{ total: 100, fecha_venta: new Date() }]) },
    };
    const svc = new NeuralAnalyticsService(prisma as any);
    const res = await svc.getMonteCarloScenarios();
    expect(res.status).toBe('INSUFFICIENT_DATA');
  });
});
