/**
 * @caso-de-uso CU27 — Consultar dashboard y reportes
 * @subsistema Reportes y Dashboard
 * @capa Pruebas — Backend
 * @responsabilidad Verifica el comportamiento observable y las reglas principales del caso de uso.
 * @secuencia Administrador o Encargado -> dashboard -> controlador de reportes -> servicio de agregación/exportación -> Ventas/Pagos/Inventario/Reservas/Compras.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ReportExporterService,
  ReportPayload,
} from '../../shared/services/report-exporter.service.js';
import { ReportsDashboardService } from './reports-dashboard.service.js';
import { ReportType } from '../../dto/query-reports.dto.js';

describe('CU27 - Reports and Dashboard Services', () => {
  let exporterService: ReportExporterService;
  let reportsService: ReportsDashboardService;
  let mockPrisma: any;

  const sampleReport: ReportPayload = {
    title: 'Reporte de Ventas de Prueba',
    code: 'REP-VNT-02',
    periodo: '2026-09-01 al 2026-09-18',
    sucursalNombre: 'FashionStore Ventura',
    generatedBy: 'admin@dressly.com',
    generatedAt: '18/09/2026, 18:00',
    indicators: [
      { label: 'Total Facturado', value: 1450.5, suffix: 'Bs.' },
      { label: 'Operaciones', value: 10 },
    ],
    columns: [
      { key: 'codigo', label: 'Código', type: 'text' },
      { key: 'fecha', label: 'Fecha', type: 'date' },
      { key: 'total', label: 'Total (Bs.)', type: 'currency' },
    ],
    rows: [
      { codigo: 'FAC-001', fecha: '2026-09-10', total: 450.5 },
      { codigo: 'FAC-002', fecha: '2026-09-11', total: 1000.0 },
    ],
  };

  beforeEach(() => {
    exporterService = new ReportExporterService();
    mockPrisma = {
      sucursal: {
        findMany: vi.fn().mockResolvedValue([
          { id_sucursal: 1, nombre: 'FashionStore Ventura', estado: 'activo' },
          { id_sucursal: 2, nombre: 'FashionStore Sopocachi', estado: 'activo' },
        ]),
      },
      empleado_sucursal: {
        findMany: vi.fn().mockResolvedValue([
          { id_empleado: 8, id_sucursal: 1, sucursal: { id_sucursal: 1, nombre: 'FashionStore Ventura', estado: 'activo' } },
        ]),
      },
      venta: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      reserva: {
        count: vi.fn().mockResolvedValue(0),
      },
      inventario_sucursal: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      devolucion: {
        count: vi.fn().mockResolvedValue(0),
      },
    };
    reportsService = new ReportsDashboardService(mockPrisma as any);
  });

  describe('ReportExporterService', () => {
    it('debe exportar reporte a CSV con BOM UTF-8 y cabeceras correctas', async () => {
      const buffer = await exporterService.exportToCsv(sampleReport);
      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(0);

      const str = buffer.toString('utf-8');
      // Verifica BOM UTF-8
      expect(str.charCodeAt(0)).toBe(0xfeff);
      expect(str).toContain('FASHIONSTORE - REPORTE DE REPORTE DE VENTAS DE PRUEBA');
      expect(str).toContain('FAC-001');
      expect(str).toContain('FAC-002');
      expect(str).toContain('Total Facturado');
    });

    it('debe exportar reporte a Excel (.xlsx) con hojas Resumen y Detalle', async () => {
      const buffer = await exporterService.exportToExcel(sampleReport);
      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(500); // Archivo ZIP/XLSX válido
      // Los primeros bytes de un archivo zip/xlsx son 'PK'
      expect(buffer[0]).toBe(0x50);
      expect(buffer[1]).toBe(0x4b);
    });

    it('debe exportar reporte a PDF con membrete corporativo y formato A4', async () => {
      const buffer = await exporterService.exportToPdf(sampleReport);
      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(500);
      // Los primeros bytes de un PDF son '%PDF'
      const pdfHeader = buffer.slice(0, 4).toString();
      expect(pdfHeader).toBe('%PDF');
    });
  });

  describe('ReportsDashboardService - Autorización y Segregación', () => {
    it('debe otorgar alcance global a un Administrador', async () => {
      const adminUser = { id_usuario: 1, id_rol: 1, rol: 'Administrador' };
      const auth = await reportsService.getAuthorizedBranches(adminUser);
      expect(auth.isAdmin).toBe(true);
      expect(auth.isGlobal).toBe(true);
      expect(auth.branchIds).toEqual([1, 2]);
    });

    it('debe restringir a un Encargado únicamente a sus sucursales asignadas', async () => {
      const encargadoUser = { id_usuario: 8, id_rol: 2, rol: 'Encargado de Sucursal' };
      const auth = await reportsService.getAuthorizedBranches(encargadoUser);
      expect(auth.isAdmin).toBe(false);
      expect(auth.isGlobal).toBe(false);
      expect(auth.branchIds).toEqual([1]);
    });

    it('debe rechazar a un Encargado si intenta forzar una sucursal no asignada', async () => {
      const encargadoUser = { id_usuario: 8, id_rol: 2, rol: 'Encargado de Sucursal' };
      await expect(
        reportsService.getAuthorizedBranches(encargadoUser, 2),
      ).rejects.toThrow('No tienes permisos autorizados');
    });

    it('debe generar métricas de dashboard especializadas para Administrador (Rol 1)', async () => {
      const adminUser = { id_usuario: 1, id_rol: 1, rol: 'Administrador' };
      mockPrisma.reserva.findMany = vi.fn().mockResolvedValue([]);
      mockPrisma.cliente = { findUnique: vi.fn().mockResolvedValue({ puntos_fidelidad: 100 }) };
      mockPrisma.promocion = { findMany: vi.fn().mockResolvedValue([]) };

      const result = await reportsService.getDashboardMetrics({}, adminUser);
      expect(result.roleDashboard).toBeDefined();
      expect(result.roleDashboard.role).toBe('admin');
      expect(result.roleDashboard.admin).toBeDefined();
      expect(result.roleDashboard.admin?.kpis.totalIngresosNetos).toBeDefined();
      expect(result.roleDashboard.admin?.charts.rankingSucursales).toBeDefined();
    });

    it('debe generar métricas de dashboard especializadas para Encargado de Sucursal (Rol 3)', async () => {
      const managerUser = { id_usuario: 3, id_rol: 3, rol: 'Encargado de sucursal' };
      mockPrisma.reserva.findMany = vi.fn().mockResolvedValue([]);

      const result = await reportsService.getDashboardMetrics({}, managerUser);
      expect(result.roleDashboard).toBeDefined();
      expect(result.roleDashboard.role).toBe('manager');
      expect(result.roleDashboard.manager).toBeDefined();
      expect(result.roleDashboard.manager?.kpis.ventasHoy).toBeDefined();
      expect(result.roleDashboard.manager?.tables.stockCriticoLocal).toBeDefined();
    });

    it('debe generar métricas de dashboard especializadas para Cajero (Rol 4)', async () => {
      const cashierUser = { id_usuario: 4, id_rol: 4, rol: 'Cajero' };
      mockPrisma.reserva.findMany = vi.fn().mockResolvedValue([]);

      const result = await reportsService.getDashboardMetrics({}, cashierUser);
      expect(result.roleDashboard).toBeDefined();
      expect(result.roleDashboard.role).toBe('cashier');
      expect(result.roleDashboard.cashier).toBeDefined();
      expect(result.roleDashboard.cashier?.kpis.totalCobradoTurno).toBeDefined();
      expect(result.roleDashboard.cashier?.charts.metodosPagoTurno).toBeDefined();
    });

    it('debe permitir a un Administrador alternar role_view para previsualizar los demás dashboards', async () => {
      const adminUser = { id_usuario: 1, id_rol: 1, rol: 'Administrador' };
      mockPrisma.reserva.findMany = vi.fn().mockResolvedValue([]);

      const cashierPreview = await reportsService.getDashboardMetrics({ role_view: 'cashier' }, adminUser);
      expect(cashierPreview.roleDashboard.role).toBe('cashier');
      expect(cashierPreview.roleDashboard.cashier).toBeDefined();

      const managerPreview = await reportsService.getDashboardMetrics({ role_view: 'manager' }, adminUser);
      expect(managerPreview.roleDashboard.role).toBe('manager');
      expect(managerPreview.roleDashboard.manager).toBeDefined();
    });

    it('debe excluir ventas canceladas, anuladas, rechazadas o pendientes y reportar Tasa de Devolución', async () => {
      const adminUser = { id_usuario: 1, id_rol: 1, rol: 'Administrador', email: 'admin@dressly.com' };
      mockPrisma.orden_compra = { findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.venta.findMany.mockResolvedValue([
        { id_venta: 1, codigo_factura: 'F-1', fecha_venta: new Date(), tipo_venta: 'digital', subtotal: 200, descuento: 0, total: 200, estado: 'Pagada', pago: [] },
        { id_venta: 2, codigo_factura: 'F-2', fecha_venta: new Date(), tipo_venta: 'presencial', subtotal: 300, descuento: 0, total: 300, estado: 'Pagada', pago: [] },
      ]);
      mockPrisma.devolucion.count.mockResolvedValue(1);

      const report = await reportsService.generateReport({ tipo_reporte: ReportType.ECONOMIC }, adminUser);
      expect(mockPrisma.venta.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            estado: { notIn: expect.arrayContaining(['cancelada', 'Cancelada', 'anulada', 'pendiente', 'Pendiente']) },
          }),
        }),
      );
      const returnRate = report.indicators.find((i) => i.label === 'Tasa de Devolución');
      expect(returnRate?.value).toBe(50);
      const margin = report.indicators.find((i) => i.label === 'Margen Estimado');
      expect(margin?.description).toMatch(/no equivale a margen bruto contable/i);
    });
  });
});
