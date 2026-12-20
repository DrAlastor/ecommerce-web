/**
 * @file neural-analytics.service.ts
 * @caso-de-uso CU29 — Consultar Dashboard (Redes Neuronales Reales con PyTorch & scikit-learn)
 * @subsistema Inteligencia de Negocios y Reportes
 * @capa Application / Orchestration Service
 * @descripcion Orquesta el entrenamiento y consulta de 3 redes neuronales reales ejecutadas en el
 * microservicio Python `ml-service/` (PyTorch CPU + scikit-learn):
 * 1. DEMAND_MLP (Supervisado): Pronóstico de demanda semanal + comparación vs líneas base + reabastecimiento real.
 * 2. CUSTOMER_AE (No Supervisado): Autoencoder simétrico (8->6->2->6->8) + K-Means++ en espacio latente 2D.
 * 3. ANOMALY_AE (No Supervisado): Autoencoder simétrico (8->6->3->6->8) para detección de ventas atípicas.
 * Los resultados y métricas reales se persisten por tenant en `ml_model_run` (cero datos sintéticos ni métricas fijas).
 */

import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { getTenantId } from '../../../../common/tenant/tenant-context.js';

export type MlModelType = 'DEMAND_MLP' | 'CUSTOMER_AE' | 'ANOMALY_AE';

export interface MlRunEnvelope {
  runId: string | null;
  modelType: MlModelType;
  status: 'READY' | 'INSUFFICIENT_DATA' | 'NOT_TRAINED';
  engine: string;
  reason?: string | null;
  minRequired?: number | null;
  dataFrom?: string | null;
  dataTo?: string | null;
  sampleCount: number;
  trainedAt: string | null;
  metrics: Record<string, any>;
  result: Record<string, any>;
  // Campos planos de conveniencia para vistas existentes
  [key: string]: any;
}

interface MlServiceResponse {
  model_type: MlModelType;
  status: 'READY' | 'INSUFFICIENT_DATA';
  reason?: string | null;
  min_required?: number | null;
  engine: string;
  data_from?: string | null;
  data_to?: string | null;
  sample_count: number;
  metrics: Record<string, any>;
  result: Record<string, any>;
  weights_summary: Record<string, any>;
}

const EXCLUDED_SALE_STATES = [
  'cancelada',
  'Cancelada',
  'CANCELADA',
  'anulada',
  'Anulada',
  'ANULADA',
  'rechazada',
  'Rechazada',
  'RECHAZADA',
  'pendiente',
  'Pendiente',
  'PENDIENTE',
];

/** PRNG determinista Mulberry32 para reproducibilidad en Monte Carlo */
function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

@Injectable()
export class NeuralAnalyticsService {
  private readonly logger = new Logger(NeuralAnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  private getMlServiceUrl(): string {
    return (process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
  }

  private getMlServiceToken(): string {
    return (process.env.ML_SERVICE_TOKEN || '').trim();
  }

  private async callMlService(endpoint: string, payload: unknown, timeoutMs = 45000): Promise<MlServiceResponse> {
    const url = `${this.getMlServiceUrl()}${endpoint}`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = this.getMlServiceToken();
    if (token) {
      headers['X-ML-Service-Token'] = token;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        this.logger.warn(`ml-service ${endpoint} respondió ${response.status}: ${text}`);
        throw new ServiceUnavailableException(
          `El microservicio ML respondió con error (${response.status}). Verifica ML_SERVICE_URL y ML_SERVICE_TOKEN.`,
        );
      }
      return (await response.json()) as MlServiceResponse;
    } catch (err: any) {
      if (err instanceof ServiceUnavailableException) throw err;
      this.logger.warn(`No se pudo conectar a ml-service (${url}): ${err?.message}`);
      throw new ServiceUnavailableException(
        'El microservicio de redes neuronales (ml-service Python/PyTorch) no está disponible en este momento.',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private formatRun(modelType: MlModelType, row: any | null): MlRunEnvelope {
    if (!row) {
      return {
        runId: null,
        modelType,
        status: 'NOT_TRAINED',
        engine: 'PyTorch CPU + scikit-learn',
        reason: 'Este modelo aún no ha sido entrenado para la empresa actual. Haz clic en "Entrenar modelos" para ejecutar el entrenamiento real.',
        sampleCount: 0,
        trainedAt: null,
        metrics: {},
        result: {},
      };
    }

    const resultObj = (row.result_json && typeof row.result_json === 'object') ? row.result_json : {};
    const metricsObj = (row.metrics_json && typeof row.metrics_json === 'object') ? row.metrics_json : {};
    return {
      runId: row.id,
      modelType,
      status: row.status,
      engine: row.engine || 'PyTorch CPU + scikit-learn',
      reason: row.reason ?? null,
      minRequired: row.min_required ?? null,
      dataFrom: row.data_from ? new Date(row.data_from).toISOString().slice(0, 10) : null,
      dataTo: row.data_to ? new Date(row.data_to).toISOString().slice(0, 10) : null,
      sampleCount: Number(row.sample_count || 0),
      trainedAt: row.trained_at ? new Date(row.trained_at).toISOString() : null,
      metrics: metricsObj,
      result: resultObj,
      ...resultObj,
    };
  }

  private async getLatestRun(modelType: MlModelType, branchId?: number): Promise<MlRunEnvelope> {
    const where: any = { model_type: modelType };
    if (modelType === 'DEMAND_MLP') {
      where.branch_id = branchId ?? null;
    }
    try {
      const latest = await this.prisma.ml_model_run.findFirst({
        where,
        orderBy: { trained_at: 'desc' },
      });
      return this.formatRun(modelType, latest);
    } catch (err: any) {
      this.logger.warn(`Error leyendo ml_model_run [${modelType}]: ${err?.message}`);
      return this.formatRun(modelType, null);
    }
  }

  private async saveRun(
    res: MlServiceResponse,
    branchId: number | undefined,
    trainedBy?: number,
  ): Promise<MlRunEnvelope> {
    const id = randomUUID();
    const row = await this.prisma.ml_model_run.create({
      data: {
        id,
        model_type: res.model_type,
        branch_id: res.model_type === 'DEMAND_MLP' ? (branchId ?? null) : null,
        status: res.status,
        engine: res.engine,
        reason: res.reason ?? null,
        min_required: res.min_required ?? null,
        data_from: res.data_from ? new Date(`${res.data_from}T00:00:00Z`) : null,
        data_to: res.data_to ? new Date(`${res.data_to}T00:00:00Z`) : null,
        sample_count: res.sample_count,
        metrics_json: res.metrics as any,
        result_json: res.result as any,
        weights_summary: res.weights_summary as any,
        trained_by: trainedBy ?? null,
      },
    });
    return this.formatRun(res.model_type, row);
  }

  private async extractValidSales(branchId?: number) {
    const where: any = { estado: { notIn: EXCLUDED_SALE_STATES } };
    if (branchId) {
      where.empleado = { empleado_sucursal: { some: { id_sucursal: branchId } } };
    }
    const ventas = await this.prisma.venta.findMany({
      where,
      include: {
        detalle_venta: { select: { cantidad: true, id_producto_variante: true } },
        cliente: { select: { nombre: true, apellido: true } },
        empleado: {
          select: {
            empleado_sucursal: { select: { id_sucursal: true }, take: 1 },
          },
        },
      },
      orderBy: { fecha_venta: 'asc' },
      take: 25000,
    });

    return ventas.map((v: any) => ({
      id_venta: v.id_venta,
      codigo_factura: v.codigo_factura || `FAC-${v.id_venta}`,
      fecha_venta: v.fecha_venta.toISOString(),
      subtotal: Number(v.subtotal || 0),
      descuento: Number(v.descuento || 0),
      total: Number(v.total || 0),
      total_units: (v.detalle_venta || []).reduce((acc: number, d: any) => acc + Number(d.cantidad || 0), 0),
      tipo_venta: v.tipo_venta || 'presencial',
      id_cliente: v.id_cliente ?? null,
      cliente_nombre: v.cliente ? `${v.cliente.nombre || ''} ${v.cliente.apellido || ''}`.trim() : null,
      _branch_id: v.empleado?.empleado_sucursal?.[0]?.id_sucursal ?? null,
      _details: v.detalle_venta || [],
    }));
  }

  private async extractVariantInventory(
    sales: Array<{ fecha_venta: string; _branch_id: number | null; _details: Array<{ cantidad: number; id_producto_variante: number }> }>,
    branchId?: number,
  ) {
    let spanDays = 30;
    if (sales.length >= 2) {
      const firstMs = Date.parse(sales[0]!.fecha_venta);
      const lastMs = Date.parse(sales[sales.length - 1]!.fecha_venta);
      spanDays = Math.max(7, Math.ceil((lastMs - firstMs) / (1000 * 60 * 60 * 24)) + 1);
    }

    const soldByBranchVariant = new Map<string, number>();
    const soldGlobalVariant = new Map<number, number>();
    for (const s of sales) {
      for (const d of s._details) {
        const vid = Number(d.id_producto_variante);
        const qty = Number(d.cantidad || 0);
        soldGlobalVariant.set(vid, (soldGlobalVariant.get(vid) || 0) + qty);
        if (s._branch_id) {
          const key = `${s._branch_id}:${vid}`;
          soldByBranchVariant.set(key, (soldByBranchVariant.get(key) || 0) + qty);
        }
      }
    }

    const inventarios = await this.prisma.inventario_sucursal.findMany({
      where: branchId ? { id_sucursal: branchId } : {},
      include: {
        sucursal: { select: { id_sucursal: true, nombre: true } },
        producto_variante: {
          include: { producto: { select: { id_producto: true, nombre: true } } },
        },
      },
      take: 500,
    });

    return inventarios.map((inv: any) => {
      const key = `${inv.id_sucursal}:${inv.id_producto_variante}`;
      const unitsSold = soldByBranchVariant.has(key)
        ? soldByBranchVariant.get(key)!
        : branchId
          ? 0
          : (soldGlobalVariant.get(inv.id_producto_variante) || 0);

      return {
        id_producto_variante: inv.id_producto_variante,
        id_producto: inv.producto_variante?.producto?.id_producto || 0,
        producto_nombre: inv.producto_variante?.producto?.nombre || 'Producto',
        sku: inv.producto_variante?.sku || `VAR-${inv.id_producto_variante}`,
        id_sucursal: inv.id_sucursal,
        sucursal_nombre: inv.sucursal?.nombre || 'Sucursal',
        stock_actual: Number(inv.stock_disponible || 0),
        stock_minimo: Number(inv.stock_minimo || 0),
        units_sold: unitsSold,
        span_days: spanDays,
      };
    });
  }

  private async extractCustomerFeatures() {
    const clientes = await this.prisma.cliente.findMany({
      include: {
        usuario: { select: { email: true } },
        venta: {
          where: { estado: { notIn: EXCLUDED_SALE_STATES } },
          include: {
            detalle_venta: {
              include: {
                producto_variante: {
                  include: { producto: { select: { id_categoria: true } } },
                },
              },
            },
          },
        },
        reserva: { select: { id_reserva: true } },
      },
      take: 5000,
    });

    const nowMs = Date.now();
    return clientes.map((c: any) => {
      const sales = c.venta || [];
      const frequency = sales.length;
      const monetary = sales.reduce((acc: number, v: any) => acc + Number(v.total || 0), 0);
      const lastSaleMs = frequency > 0 ? Math.max(...sales.map((v: any) => new Date(v.fecha_venta).getTime())) : nowMs;
      const recencyDays = frequency > 0 ? Math.max(0, (nowMs - lastSaleMs) / (1000 * 60 * 60 * 24)) : 0;
      const avgTicket = frequency > 0 ? monetary / frequency : 0;

      const categories = new Set<number>();
      let totalUnits = 0;
      let digitalCount = 0;
      for (const v of sales) {
        if (String(v.tipo_venta || '').toLowerCase() === 'digital') digitalCount += 1;
        for (const d of v.detalle_venta || []) {
          totalUnits += Number(d.cantidad || 0);
          const catId = d.producto_variante?.producto?.id_categoria;
          if (catId) categories.add(Number(catId));
        }
      }

      return {
        id_cliente: c.id_cliente,
        nombre_completo: `${c.nombre || ''} ${c.apellido || ''}`.trim() || `Cliente #${c.id_cliente}`,
        email: c.usuario?.email || '',
        telefono: c.telefono || '',
        puntos_fidelidad: Number(c.puntos_fidelidad || 0),
        recency_days: Number(recencyDays.toFixed(1)),
        frequency_count: frequency,
        monetary_total: Number(monetary.toFixed(2)),
        avg_ticket: Number(avgTicket.toFixed(2)),
        distinct_categories: categories.size,
        digital_ratio: frequency > 0 ? Number((digitalCount / frequency).toFixed(3)) : 0,
        total_units: totalUnits,
        reservations_count: (c.reserva || []).length,
      };
    });
  }

  /**
   * Entrena en `ml-service` (PyTorch CPU + scikit-learn) y persiste las corridas en `ml_model_run`.
   */
  async trainModels(options: {
    branchId?: number;
    models?: MlModelType[];
    userId?: number;
  }): Promise<{ tenant: string; trainedAt: string; runs: Record<string, MlRunEnvelope> }> {
    const tenantId = getTenantId();
    const targetModels: MlModelType[] =
      options.models && options.models.length > 0
        ? options.models
        : ['DEMAND_MLP', 'CUSTOMER_AE', 'ANOMALY_AE'];

    const runs: Record<string, MlRunEnvelope> = {};
    const needSales = targetModels.includes('DEMAND_MLP') || targetModels.includes('ANOMALY_AE');
    const rawSales = needSales ? await this.extractValidSales(options.branchId) : [];
    const salesPayload = rawSales.map(({ _branch_id: _b, _details: _d, ...rest }) => rest);

    if (targetModels.includes('DEMAND_MLP')) {
      const variantInventory = await this.extractVariantInventory(rawSales, options.branchId);
      const res = await this.callMlService('/train/demand', {
        tenant_id: tenantId,
        sales: salesPayload,
        variant_inventory: variantInventory,
        horizon_weeks: 4,
      });
      runs.DEMAND_MLP = await this.saveRun(res, options.branchId, options.userId);
    }

    if (targetModels.includes('CUSTOMER_AE')) {
      const customers = await this.extractCustomerFeatures();
      const res = await this.callMlService('/train/customers', {
        tenant_id: tenantId,
        customers,
        max_clusters: 4,
      });
      runs.CUSTOMER_AE = await this.saveRun(res, undefined, options.userId);
    }

    if (targetModels.includes('ANOMALY_AE')) {
      const res = await this.callMlService('/train/anomalies', {
        tenant_id: tenantId,
        sales: salesPayload,
        threshold_percentile: 95.0,
      });
      runs.ANOMALY_AE = await this.saveRun(res, undefined, options.userId);
    }

    return {
      tenant: tenantId,
      trainedAt: new Date().toISOString(),
      runs,
    };
  }

  /**
   * 1. Supervisado: Demanda semanal (MLP PyTorch) + matriz real de reabastecimiento.
   */
  async getDemandForecasting(branchId?: number): Promise<MlRunEnvelope> {
    return this.getLatestRun('DEMAND_MLP', branchId);
  }

  /**
   * 2. No Supervisado: Autoencoder PyTorch (8->6->2->6->8) + K-Means++ en espacio latente 2D.
   */
  async getRfmCustomerSegmentation(): Promise<MlRunEnvelope> {
    return this.getLatestRun('CUSTOMER_AE');
  }

  /**
   * 3. No Supervisado: Detección de ventas atípicas con Autoencoder PyTorch (error de reconstrucción p95).
   */
  async getAnomalyDetection(): Promise<MlRunEnvelope> {
    return this.getLatestRun('ANOMALY_AE');
  }

  /**
   * Simulación estocástica de Monte Carlo corregida (mantenida solo por compatibilidad API).
   * Cero arreglos sintéticos: usa rango real de fechas y bootstrap reproducible sobre ventas reales.
   */
  async getMonteCarloScenarios(params?: {
    horizonDays?: number;
    growthRatePercent?: number;
    branchId?: number;
  }) {
    const horizonDays = Math.min(90, Math.max(7, Number(params?.horizonDays) || 30));
    const growthRate = (Number(params?.growthRatePercent) || 0) / 100;

    const whereClause: any = { estado: { notIn: EXCLUDED_SALE_STATES } };
    if (params?.branchId) {
      whereClause.empleado = { empleado_sucursal: { some: { id_sucursal: params.branchId } } };
    }

    const ventas = await this.prisma.venta.findMany({
      where: whereClause,
      select: { total: true, fecha_venta: true },
      orderBy: { fecha_venta: 'asc' },
      take: 2000,
    });

    const amounts = ventas.map((v: any) => Number(v.total || 0)).filter((a: number) => a > 0);
    if (amounts.length < 5) {
      return {
        status: 'INSUFFICIENT_DATA',
        reason: `Se encontraron ${amounts.length} venta(s) válida(s). Se requieren al menos 5 ventas reales para simular escenarios.`,
        minRequired: 5,
        sampleCount: amounts.length,
      };
    }

    const minMs = ventas[0]!.fecha_venta.getTime();
    const maxMs = ventas[ventas.length - 1]!.fecha_venta.getTime();
    const spanDays = Math.max(1, Math.ceil((maxMs - minMs) / (1000 * 60 * 60 * 24)) + 1);
    const dailyLambda = amounts.length / spanDays;
    const adjustedLambda = Math.max(0.05, dailyLambda * (1 + growthRate));

    const rand = createSeededRandom(42 + horizonDays + Math.round(growthRate * 1000));
    const samplePoisson = (lambda: number): number => {
      const L = Math.exp(-lambda);
      let k = 0;
      let p = 1;
      do {
        k += 1;
        p *= rand();
      } while (p > L && k < 200);
      return k - 1;
    };

    const iterations = 1000;
    const revenues: number[] = [];
    for (let i = 0; i < iterations; i++) {
      let total = 0;
      for (let d = 0; d < horizonDays; d++) {
        const txCount = samplePoisson(adjustedLambda);
        for (let t = 0; t < txCount; t++) {
          total += amounts[Math.floor(rand() * amounts.length)]!;
        }
      }
      revenues.push(Math.round(total));
    }
    revenues.sort((a, b) => a - b);

    const meanTicket = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    return {
      status: 'READY',
      parameters: {
        horizonDays,
        growthRatePercent: Number((growthRate * 100).toFixed(1)),
        simulationsCount: iterations,
        dailyLambdaTransactions: Number(dailyLambda.toFixed(3)),
        observedSpanDays: spanDays,
        averageTicket: Number(meanTicket.toFixed(2)),
        sampleCount: amounts.length,
        seed: 42,
      },
      scenarios: {
        conservativeP10: revenues[Math.floor(iterations * 0.1)],
        baseP50: revenues[Math.floor(iterations * 0.5)],
        optimisticP90: revenues[Math.floor(iterations * 0.9)],
      },
    };
  }
}
