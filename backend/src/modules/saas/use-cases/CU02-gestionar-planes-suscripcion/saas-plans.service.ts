import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { CreateSaasPlanDto, UpdateSaasPlanDto } from './saas-plans.dto.js';
import { BitacoraService } from '../../../users-security/shared/services/bitacora.service.js';
import { SaasDbService, type SaasPlanDbRow } from '../../services/saas-db.service.js';

export interface SaasPlanItem {
  id: number;
  codigo: string;
  nombre: string;
  tipo_plan: string;
  descripcion: string;
  precio_mensual: number;
  precio_anual: number;
  moneda: string;
  duracion_prueba_dias: number;
  requiere_pago: boolean;
  limite_usuarios: number;
  limite_sucursales: number;
  limite_almacenes: number;
  limite_productos: number;
  permite_offline: boolean;
  permite_ia_reportes: boolean;
  permite_ml_analytics: boolean;
  fecha_creacion: string;
  fecha_modificacion: string;
  activo: boolean;
}

@Injectable()
export class SaasPlansService {
  private readonly logger = new Logger(SaasPlansService.name);
  private readonly dataDir = path.resolve(process.cwd(), 'data');
  private readonly plansFile = path.resolve(this.dataDir, 'saas_plans.json');

  private defaultPlans: SaasPlanItem[] = [
    {
      id: 1,
      codigo: 'PRUEBA',
      nombre: 'Plan de Prueba',
      tipo_plan: 'PRUEBA',
      descripcion: 'Acceso gratuito durante 7 días para evaluar el sistema.',
      precio_mensual: 0.0,
      precio_anual: 0.0,
      moneda: 'USD',
      duracion_prueba_dias: 7,
      requiere_pago: false,
      limite_usuarios: 3,
      limite_sucursales: 1,
      limite_almacenes: 1,
      limite_productos: 100,
      permite_offline: true,
      permite_ia_reportes: false,
      permite_ml_analytics: true,
      fecha_creacion: new Date().toISOString(),
      fecha_modificacion: new Date().toISOString(),
      activo: true,
    },
    {
      id: 2,
      codigo: 'BASICO',
      nombre: 'Plan Básico',
      tipo_plan: 'BASICO',
      descripcion: 'Funciones estándar para pequeños negocios de una sola tienda.',
      precio_mensual: 29.9,
      precio_anual: 299.0,
      moneda: 'USD',
      duracion_prueba_dias: 0,
      requiere_pago: true,
      limite_usuarios: 10,
      limite_sucursales: 1,
      limite_almacenes: 1,
      limite_productos: 1000,
      permite_offline: true,
      permite_ia_reportes: false,
      permite_ml_analytics: true,
      fecha_creacion: new Date().toISOString(),
      fecha_modificacion: new Date().toISOString(),
      activo: true,
    },
    {
      id: 3,
      codigo: 'PREMIUM',
      nombre: 'Plan Premium',
      tipo_plan: 'PREMIUM',
      descripcion: 'Gestión multi-sucursal y reportes inteligentes.',
      precio_mensual: 69.9,
      precio_anual: 699.0,
      moneda: 'USD',
      duracion_prueba_dias: 0,
      requiere_pago: true,
      limite_usuarios: 30,
      limite_sucursales: 3,
      limite_almacenes: 5,
      limite_productos: 5000,
      permite_offline: true,
      permite_ia_reportes: true,
      permite_ml_analytics: true,
      fecha_creacion: new Date().toISOString(),
      fecha_modificacion: new Date().toISOString(),
      activo: true,
    },
    {
      id: 4,
      codigo: 'CORPORATIVO',
      nombre: 'Plan Corporativo',
      tipo_plan: 'CORPORATIVO',
      descripcion: 'Organizaciones medianas con IA de reportes y BI con Machine Learning.',
      precio_mensual: 149.9,
      precio_anual: 1499.0,
      moneda: 'USD',
      duracion_prueba_dias: 0,
      requiere_pago: true,
      limite_usuarios: 100,
      limite_sucursales: 10,
      limite_almacenes: 20,
      limite_productos: 20000,
      permite_offline: true,
      permite_ia_reportes: true,
      permite_ml_analytics: true,
      fecha_creacion: new Date().toISOString(),
      fecha_modificacion: new Date().toISOString(),
      activo: true,
    },
    {
      id: 5,
      codigo: 'EMPRESARIAL',
      nombre: 'Plan Empresarial',
      tipo_plan: 'EMPRESARIAL',
      descripcion: 'Solución completa sin límites, soporte prioritario y aislamiento total.',
      precio_mensual: 299.9,
      precio_anual: 2999.0,
      moneda: 'USD',
      duracion_prueba_dias: 0,
      requiere_pago: true,
      limite_usuarios: 500,
      limite_sucursales: 50,
      limite_almacenes: 100,
      limite_productos: 100000,
      permite_offline: true,
      permite_ia_reportes: true,
      permite_ml_analytics: true,
      fecha_creacion: new Date().toISOString(),
      fecha_modificacion: new Date().toISOString(),
      activo: true,
    },
  ];

  constructor(
    private readonly saasDb: SaasDbService,
    private readonly bitacoraService: BitacoraService,
  ) {}

  private mapDbRow(r: SaasPlanDbRow): SaasPlanItem {
    return {
      id: r.id,
      codigo: r.codigo,
      nombre: r.nombre,
      tipo_plan: r.tipo_plan,
      descripcion: r.descripcion,
      precio_mensual: Number(r.precio_mensual),
      precio_anual: Number(r.precio_anual),
      moneda: r.moneda,
      duracion_prueba_dias: r.duracion_prueba_dias,
      requiere_pago: r.requiere_pago,
      limite_usuarios: r.limite_usuarios,
      limite_sucursales: r.limite_sucursales,
      limite_almacenes: r.limite_almacenes,
      limite_productos: r.limite_productos,
      permite_offline: r.permite_offline,
      permite_ia_reportes: r.permite_ia_reportes,
      permite_ml_analytics: r.permite_ml_analytics,
      fecha_creacion: r.fecha_creacion ? new Date(r.fecha_creacion).toISOString() : new Date().toISOString(),
      fecha_modificacion: r.fecha_modificacion ? new Date(r.fecha_modificacion).toISOString() : new Date().toISOString(),
      activo: r.activo !== false,
    };
  }

  private loadLocalPlans(): SaasPlanItem[] {
    try {
      if (fs.existsSync(this.plansFile)) {
        return JSON.parse(fs.readFileSync(this.plansFile, 'utf8'));
      }
    } catch (e: any) {
      this.logger.warn(`Error leyendo archivo local de planes: ${e.message}`);
    }
    return this.defaultPlans;
  }

  private saveLocalPlans(plans: SaasPlanItem[]): void {
    try {
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
      }
      fs.writeFileSync(this.plansFile, JSON.stringify(plans, null, 2), 'utf8');
    } catch (e: any) {
      this.logger.warn(`Error guardando archivo local de planes: ${e.message}`);
    }
  }

  /**
   * CU02 - Listar todos los planes de suscripción (PostgreSQL SaaS como fuente primaria)
   */
  async findAll(): Promise<SaasPlanItem[]> {
    const dbRows = await this.saasDb.listPlans();
    if (dbRows && dbRows.length > 0) {
      return dbRows.map((r) => this.mapDbRow(r));
    }
    return this.loadLocalPlans();
  }

  /**
   * CU02 - Consultar plan por ID
   */
  async findById(id: number): Promise<SaasPlanItem> {
    const plans = await this.findAll();
    const plan = plans.find((p) => p.id === id);
    if (!plan) {
      throw new NotFoundException(`Plan de suscripción #${id} no encontrado`);
    }
    return plan;
  }

  /**
   * CU02 - Crear nuevo plan de suscripción
   */
  async create(dto: CreateSaasPlanDto, user?: any, ip?: string): Promise<SaasPlanItem> {
    const plans = await this.findAll();
    const normalizedCode = dto.codigo.trim().toUpperCase();

    if (plans.some((p) => p.codigo.toUpperCase() === normalizedCode)) {
      throw new BadRequestException(`El código de plan "${normalizedCode}" ya se encuentra registrado.`);
    }

    const dbCreated = await this.saasDb.createPlan({
      codigo: normalizedCode,
      nombre: dto.nombre,
      tipo_plan: dto.tipo_plan || 'PERSONALIZADO',
      descripcion: dto.descripcion,
      precio_mensual: dto.precio_mensual,
      precio_anual: dto.precio_anual,
      moneda: dto.moneda || 'USD',
      duracion_prueba_dias: dto.duracion_prueba_dias || 0,
      requiere_pago: dto.requiere_pago !== false,
      limite_usuarios: dto.limite_usuarios || 10,
      limite_sucursales: dto.limite_sucursales || 1,
      limite_almacenes: dto.limite_almacenes || 1,
      limite_productos: dto.limite_productos || 1000,
      permite_offline: dto.permite_offline !== false,
      permite_ia_reportes: dto.permite_ia_reportes || false,
      permite_ml_analytics: dto.permite_ml_analytics || false,
      activo: dto.activo !== false,
    });
    let createdItem: SaasPlanItem | null = dbCreated ? this.mapDbRow(dbCreated) : null;

    if (!createdItem) {
      const nextId = Math.max(...plans.map((p) => p.id), 0) + 1;
      createdItem = {
        id: nextId,
        codigo: normalizedCode,
        nombre: dto.nombre,
        tipo_plan: dto.tipo_plan || 'PERSONALIZADO',
        descripcion: dto.descripcion,
        precio_mensual: dto.precio_mensual,
        precio_anual: dto.precio_anual,
        moneda: dto.moneda || 'USD',
        duracion_prueba_dias: dto.duracion_prueba_dias || 0,
        requiere_pago: dto.requiere_pago !== false,
        limite_usuarios: dto.limite_usuarios || 10,
        limite_sucursales: dto.limite_sucursales || 1,
        limite_almacenes: dto.limite_almacenes || 1,
        limite_productos: dto.limite_productos || 1000,
        permite_offline: dto.permite_offline !== false,
        permite_ia_reportes: dto.permite_ia_reportes || false,
        permite_ml_analytics: dto.permite_ml_analytics || false,
        fecha_creacion: new Date().toISOString(),
        fecha_modificacion: new Date().toISOString(),
        activo: dto.activo !== false,
      };
      plans.push(createdItem);
      this.saveLocalPlans(plans);
    }

    // Auditoría
    await this.bitacoraService.logAction(
      'Creación de Plan de Suscripción (CU02)',
      `Nuevo plan creado: ${createdItem.nombre} (${createdItem.codigo}) con precio mensual $${createdItem.precio_mensual}`,
      user?.id || 1,
      ip || '127.0.0.1',
    );

    return createdItem;
  }

  /**
   * CU02 - Actualizar plan de suscripción existente
   */
  async update(id: number, dto: UpdateSaasPlanDto, user?: any, ip?: string): Promise<SaasPlanItem> {
    const plans = await this.findAll();
    const index = plans.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new NotFoundException(`Plan #${id} no encontrado`);
    }

    const dbUpdated = await this.saasDb.updatePlan(id, {
      nombre: dto.nombre ?? null,
      tipo_plan: dto.tipo_plan ?? null,
      descripcion: dto.descripcion ?? null,
      precio_mensual: dto.precio_mensual ?? null,
      precio_anual: dto.precio_anual ?? null,
      moneda: dto.moneda ?? null,
      duracion_prueba_dias: dto.duracion_prueba_dias ?? null,
      requiere_pago: dto.requiere_pago ?? null,
      limite_usuarios: dto.limite_usuarios ?? null,
      limite_sucursales: dto.limite_sucursales ?? null,
      limite_almacenes: dto.limite_almacenes ?? null,
      limite_productos: dto.limite_productos ?? null,
      permite_offline: dto.permite_offline ?? null,
      permite_ia_reportes: dto.permite_ia_reportes ?? null,
      permite_ml_analytics: dto.permite_ml_analytics ?? null,
      activo: dto.activo ?? null,
    });
    let updatedItem: SaasPlanItem | null = dbUpdated ? this.mapDbRow(dbUpdated) : null;

    if (!updatedItem) {
      const existing = plans[index];
      updatedItem = {
        ...existing,
        ...dto,
        fecha_modificacion: new Date().toISOString(),
      };
      plans[index] = updatedItem;
      this.saveLocalPlans(plans);
    }

    // Auditoría
    await this.bitacoraService.logAction(
      'Actualización de Plan de Suscripción (CU02)',
      `Plan actualizado: ${updatedItem.nombre} (#${id}). Precio mensual: $${updatedItem.precio_mensual}, Activo: ${updatedItem.activo}`,
      user?.id || 1,
      ip || '127.0.0.1',
    );

    return updatedItem;
  }

  /**
   * CU02 - Desactivar o eliminar plan de suscripción
   */
  async delete(id: number, user?: any, ip?: string): Promise<{ success: boolean; message: string }> {
    const plans = await this.findAll();
    const plan = plans.find((p) => p.id === id);
    if (!plan) {
      throw new NotFoundException(`Plan #${id} no encontrado`);
    }

    const deleteRes = await this.saasDb.deletePlan(id);
    if (deleteRes.handled && deleteRes.archived) {
      await this.bitacoraService.logAction(
        'Desactivación de Plan de Suscripción (CU02)',
        `Plan #${id} (${plan.nombre}) archivado/desactivado por tener ${deleteRes.activeSubs} inquilinos activos vinculados.`,
        user?.id || 1,
        ip || '127.0.0.1',
      );
      return {
        success: true,
        message: `El plan tiene ${deleteRes.activeSubs} empresa(s) con suscripción activa. Ha sido archivado/desactivado para nuevas contrataciones sin afectar a los inquilinos actuales.`,
      };
    }

    if (!deleteRes.handled) {
      const updatedList = plans.filter((p) => p.id !== id);
      this.saveLocalPlans(updatedList);
    }

    await this.bitacoraService.logAction(
      'Eliminación de Plan de Suscripción (CU02)',
      `Plan #${id} (${plan.nombre}) eliminado del catálogo comercial.`,
      user?.id || 1,
      ip || '127.0.0.1',
    );

    return {
      success: true,
      message: `El plan "${plan.nombre}" ha sido eliminado exitosamente.`,
    };
  }
}

