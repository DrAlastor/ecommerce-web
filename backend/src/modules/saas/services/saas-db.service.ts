import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import pkg from 'pg';
const { Pool } = pkg;

export interface SaasCompanyRow {
  id: number;
  codigo_empresa: string;
  razon_social: string;
  nombre_comercial: string;
  nit: string | null;
  direccion: string | null;
  telefono: string | null;
  email: string;
  ciudad_nombre: string;
  pais: string;
  moneda_principal: string;
  moneda_secundaria: string | null;
  estado: string;
  fecha_creacion: Date;
  fecha_modificacion: Date;
  nombre_database: string | null;
  plan_codigo: string | null;
  plan_nombre: string | null;
  precio_mensual: string | number | null;
  ciclo_facturacion: string | null;
  suscripcion_estado: string | null;
  logo_url: string | null;
  qr_cuenta_banco: string | null;
  qr_numero_cuenta: string | null;
  qr_titular: string | null;
  qr_documento_titular: string | null;
  qr_imagen_url: string | null;
  qr_tipo_cobro: string | null;
  max_quota_mb: number | null;
  max_connections: number | null;
}

export interface SaasBackupDbRow {
  id: number;
  empresa_id: number;
  tenant_database_id: number;
  codigo_empresa: string;
  nombre_comercial: string;
  nombre_database: string;
  nombre_archivo: string;
  tamano_bytes: string | number;
  estado: string;
  fecha_creacion: Date;
  tipo_backup: string | null;
  solicitado_por: string | null;
  checksum_sha256: string | null;
}

@Injectable()
export class SaasDbService implements OnModuleDestroy {
  private readonly logger = new Logger(SaasDbService.name);
  private pool: pkg.Pool | null = null;

  constructor(private readonly configService: ConfigService) {}

  private getPool(): pkg.Pool | null {
    if (this.pool) return this.pool;
    const rawUrl = this.configService.get<string>('DATABASE_URL') || process.env.DATABASE_URL;
    if (!rawUrl) return null;

    try {
      const urlObj = new URL(rawUrl);
      urlObj.pathname = '/SaaS';
      const isLocal = urlObj.hostname === 'localhost' || urlObj.hostname === '127.0.0.1';
      this.pool = new Pool({
        connectionString: urlObj.toString(),
        max: 5,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 8_000,
        ssl: isLocal ? undefined : { rejectUnauthorized: false },
      });
      return this.pool;
    } catch (err: any) {
      this.logger.warn(`No se pudo inicializar pool hacia BD SaaS: ${err.message}`);
      return null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.end().catch(() => {});
      this.pool = null;
    }
  }

  async listCompanies(): Promise<SaasCompanyRow[] | null> {
    const pool = this.getPool();
    if (!pool) return null;
    try {
      const res = await pool.query<SaasCompanyRow>(`
        SELECT
          e.id,
          e.codigo_empresa,
          e.razon_social,
          e.nombre_comercial,
          e.nit,
          e.direccion,
          e.telefono,
          e.email,
          e.ciudad_nombre,
          pa.nombre AS pais,
          mp.codigo AS moneda_principal,
          ms.codigo AS moneda_secundaria,
          e.estado,
          e.fecha_creacion,
          e.fecha_modificacion,
          td.nombre_database,
          pl.codigo AS plan_codigo,
          pl.nombre AS plan_nombre,
          pl.precio_mensual,
          s.ciclo_facturacion,
          s.estado AS suscripcion_estado,
          ec.logo_url,
          ec.qr_cuenta_banco,
          ec.qr_numero_cuenta,
          ec.qr_titular,
          ec.qr_documento_titular,
          ec.qr_imagen_url,
          ec.qr_tipo_cobro,
          ec.max_quota_mb,
          ec.max_connections
        FROM empresa e
        JOIN pais pa ON pa.id = e.pais_id
        JOIN moneda mp ON mp.id = e.moneda_principal_id
        LEFT JOIN moneda ms ON ms.id = e.moneda_secundaria_id
        LEFT JOIN empresa_config ec ON ec.empresa_id = e.id
        LEFT JOIN LATERAL (
          SELECT nombre_database
          FROM tenant_database
          WHERE empresa_id = e.id
          ORDER BY id DESC
          LIMIT 1
        ) td ON true
        LEFT JOIN LATERAL (
          SELECT plan_id, ciclo_facturacion, estado
          FROM suscripcion
          WHERE empresa_id = e.id
          ORDER BY id DESC
          LIMIT 1
        ) s ON true
        LEFT JOIN planes_suscripcion pl ON pl.id = s.plan_id
        ORDER BY e.id ASC
      `);
      return res.rows;
    } catch (err: any) {
      this.logger.warn(`Error leyendo empresas desde BD SaaS: ${err.message}`);
      return null;
    }
  }

  async updateCompanyAdmin(
    tenantKey: string,
    payload: {
      nombre_comercial: string;
      razon_social: string;
      nit?: string;
      email: string;
      telefono?: string;
      ciudad_nombre?: string;
      direccion?: string;
      estado?: string;
      planId?: string;
    },
  ): Promise<boolean> {
    const pool = this.getPool();
    if (!pool) return false;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const empRes = await client.query<{ id: number }>(
        'SELECT id FROM empresa WHERE LOWER(codigo_empresa) = LOWER($1) LIMIT 1',
        [tenantKey],
      );
      if (empRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return false;
      }
      const empId = empRes.rows[0]!.id;

      await client.query(
        `
          UPDATE empresa SET
            nombre_comercial = $1,
            razon_social = $2,
            nit = COALESCE($3, nit),
            email = $4,
            telefono = COALESCE($5, telefono),
            ciudad_nombre = COALESCE($6, ciudad_nombre),
            direccion = COALESCE($7, direccion),
            estado = COALESCE($8, estado),
            fecha_modificacion = NOW()
          WHERE id = $9
        `,
        [
          payload.nombre_comercial,
          payload.razon_social,
          payload.nit ?? null,
          payload.email,
          payload.telefono ?? null,
          payload.ciudad_nombre ?? null,
          payload.direccion ?? null,
          payload.estado ?? null,
          empId,
        ],
      );

      if (payload.planId) {
        const planRes = await client.query<{ id: number }>(
          'SELECT id FROM planes_suscripcion WHERE UPPER(codigo) = UPPER($1) LIMIT 1',
          [payload.planId],
        );
        if (planRes.rows.length > 0) {
          await client.query(
            `
              UPDATE suscripcion SET
                plan_id = $1,
                estado = COALESCE($2, estado),
                fecha_modificacion = NOW()
              WHERE empresa_id = $3
            `,
            [planRes.rows[0]!.id, payload.estado ?? null, empId],
          );
        }
      }

      await client.query('COMMIT');
      return true;
    } catch (err: any) {
      await client.query('ROLLBACK').catch(() => {});
      this.logger.warn(`Error actualizando empresa [${tenantKey}] en BD SaaS: ${err.message}`);
      return false;
    } finally {
      client.release();
    }
  }

  async ensureTenantRegistered(payload: {
    codigo_empresa: string;
    razon_social: string;
    nombre_comercial: string;
    nit?: string;
    direccion?: string;
    telefono?: string;
    email: string;
    ciudad_nombre?: string;
    pais?: string;
    moneda_principal?: string;
    moneda_secundaria?: string;
    plan_id?: string;
    database_name: string;
  }): Promise<boolean> {
    const pool = this.getPool();
    if (!pool) return false;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query<{ id: number }>(
        'SELECT id FROM empresa WHERE LOWER(codigo_empresa) = LOWER($1) LIMIT 1',
        [payload.codigo_empresa],
      );
      if (existing.rows.length > 0) {
        await client.query('ROLLBACK');
        return true;
      }

      const rawUrl = this.configService.get<string>('DATABASE_URL') || process.env.DATABASE_URL || '';
      const host = rawUrl ? new URL(rawUrl).hostname : 'localhost';

      const paisRes = await client.query<{ id: number }>(
        'SELECT id FROM pais WHERE LOWER(nombre) = LOWER($1) OR LOWER(codigo_iso2) = LOWER($1) ORDER BY id LIMIT 1',
        [payload.pais || 'Bolivia'],
      );
      const paisId =
        paisRes.rows[0]?.id ??
        (await client.query<{ id: number }>('SELECT id FROM pais ORDER BY id LIMIT 1')).rows[0]?.id ??
        1;

      const monPRes = await client.query<{ id: number }>(
        'SELECT id FROM moneda WHERE UPPER(codigo) = UPPER($1) LIMIT 1',
        [payload.moneda_principal || 'BOB'],
      );
      const monPId =
        monPRes.rows[0]?.id ??
        (await client.query<{ id: number }>('SELECT id FROM moneda ORDER BY id LIMIT 1')).rows[0]?.id ??
        1;

      const monSRes = await client.query<{ id: number }>(
        'SELECT id FROM moneda WHERE UPPER(codigo) = UPPER($1) LIMIT 1',
        [payload.moneda_secundaria || 'USD'],
      );
      const monSId = monSRes.rows[0]?.id ?? null;

      const planCode = (payload.plan_id || 'PRUEBA').toUpperCase();
      const planRes = await client.query<{ id: number }>(
        'SELECT id FROM planes_suscripcion WHERE UPPER(codigo) = $1 LIMIT 1',
        [planCode],
      );
      const planId =
        planRes.rows[0]?.id ??
        (await client.query<{ id: number }>('SELECT id FROM planes_suscripcion ORDER BY id LIMIT 1')).rows[0]?.id ??
        1;

      const ins = await client.query<{ id: number }>(
        `
          INSERT INTO empresa (
            pais_id, moneda_principal_id, moneda_secundaria_id, codigo_empresa,
            razon_social, nombre_comercial, nit, direccion, telefono, email,
            ciudad_nombre, estado, fecha_creacion, fecha_modificacion
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'ACTIVO',NOW(),NOW())
          RETURNING id
        `,
        [
          paisId,
          monPId,
          monSId,
          payload.codigo_empresa,
          payload.razon_social,
          payload.nombre_comercial,
          payload.nit ?? null,
          payload.direccion ?? null,
          payload.telefono ?? null,
          payload.email,
          payload.ciudad_nombre || 'Santa Cruz de la Sierra',
        ],
      );
      const empId = ins.rows[0]!.id;

      await client.query(
        `
          INSERT INTO tenant_database (
            empresa_id, nombre_database, nombre_esquema, cloud_instance, host,
            port, cloud_provider, estado, version_esquema, fecha_creacion, fecha_modificacion
          ) VALUES ($1,$2,$3,$4,$4,5432,'AZURE','ACTIVO','1.0.0',NOW(),NOW())
        `,
        [empId, payload.database_name, `public_${payload.codigo_empresa.replace(/[^a-z0-9_]/g, '_')}`, host],
      );

      await client.query(
        `
          INSERT INTO suscripcion (
            empresa_id, plan_id, ciclo_facturacion, estado, es_prueba, auto_renovacion,
            fecha_inicio, fecha_fin, fecha_creacion, fecha_modificacion
          ) VALUES ($1,$2,'MENSUAL','ACTIVO',$3,false,NOW(),NOW() + interval '1 month',NOW(),NOW())
        `,
        [empId, planId, planCode === 'PRUEBA'],
      );

      await client.query('COMMIT');
      return true;
    } catch (err: any) {
      await client.query('ROLLBACK').catch(() => {});
      this.logger.warn(`Error registrando tenant [${payload.codigo_empresa}] en BD SaaS: ${err.message}`);
      return false;
    } finally {
      client.release();
    }
  }

  async upsertCompanyConfig(
    tenantKey: string,
    cfg: {
      logo_url?: string | null;
      qr_cuenta_banco?: string | null;
      qr_numero_cuenta?: string | null;
      qr_titular?: string | null;
      qr_documento_titular?: string | null;
      qr_imagen_url?: string | null;
      qr_tipo_cobro?: string | null;
      max_quota_mb?: number | null;
      max_connections?: number | null;
    },
  ): Promise<boolean> {
    const pool = this.getPool();
    if (!pool) return false;
    try {
      const empRes = await pool.query<{ id: number }>(
        'SELECT id FROM empresa WHERE LOWER(codigo_empresa) = LOWER($1) LIMIT 1',
        [tenantKey],
      );
      if (empRes.rows.length === 0) return false;
      const empId = empRes.rows[0]!.id;
      await pool.query(
        `
          INSERT INTO empresa_config (
            empresa_id, logo_url, qr_cuenta_banco, qr_numero_cuenta, qr_titular,
            qr_documento_titular, qr_imagen_url, qr_tipo_cobro, max_quota_mb, max_connections, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8,
            COALESCE($9, 2048), COALESCE($10, 30), NOW()
          )
          ON CONFLICT (empresa_id) DO UPDATE SET
            logo_url = COALESCE($2, empresa_config.logo_url),
            qr_cuenta_banco = COALESCE($3, empresa_config.qr_cuenta_banco),
            qr_numero_cuenta = COALESCE($4, empresa_config.qr_numero_cuenta),
            qr_titular = COALESCE($5, empresa_config.qr_titular),
            qr_documento_titular = COALESCE($6, empresa_config.qr_documento_titular),
            qr_imagen_url = COALESCE($7, empresa_config.qr_imagen_url),
            qr_tipo_cobro = COALESCE($8, empresa_config.qr_tipo_cobro),
            max_quota_mb = COALESCE($9, empresa_config.max_quota_mb),
            max_connections = COALESCE($10, empresa_config.max_connections),
            updated_at = NOW()
        `,
        [
          empId,
          cfg.logo_url ?? null,
          cfg.qr_cuenta_banco ?? null,
          cfg.qr_numero_cuenta ?? null,
          cfg.qr_titular ?? null,
          cfg.qr_documento_titular ?? null,
          cfg.qr_imagen_url ?? null,
          cfg.qr_tipo_cobro ?? null,
          cfg.max_quota_mb ?? null,
          cfg.max_connections ?? null,
        ],
      );
      return true;
    } catch (err: any) {
      this.logger.warn(`Error guardando empresa_config [${tenantKey}] en BD SaaS: ${err.message}`);
      return false;
    }
  }

  async listBackups(tenantKey?: string): Promise<SaasBackupDbRow[] | null> {
    const pool = this.getPool();
    if (!pool) return null;
    try {
      const hasFilter = Boolean(tenantKey && tenantKey !== 'ALL');
      const res = await pool.query<SaasBackupDbRow>(
        `
          SELECT
            hb.id,
            hb.empresa_id,
            hb.tenant_database_id,
            e.codigo_empresa,
            e.nombre_comercial,
            td.nombre_database,
            hb.nombre_archivo,
            hb.tamano_bytes,
            hb.estado,
            hb.fecha_creacion,
            hb.tipo_backup,
            hb.solicitado_por,
            hb.checksum_sha256
          FROM historial_backups hb
          JOIN empresa e ON e.id = hb.empresa_id
          JOIN tenant_database td ON td.id = hb.tenant_database_id
          ${hasFilter ? 'WHERE LOWER(e.codigo_empresa) = LOWER($1)' : ''}
          ORDER BY hb.fecha_creacion DESC
        `,
        hasFilter ? [tenantKey!] : [],
      );
      return res.rows;
    } catch (err: any) {
      this.logger.warn(`Error listando backups desde BD SaaS: ${err.message}`);
      return null;
    }
  }

  async insertBackup(payload: {
    tenantKey: string;
    nombreArchivo: string;
    rutaStorage: string;
    tamanoBytes: number;
    tipoBackup: string;
    solicitadoPor: string;
    checksumSha256: string;
  }): Promise<number | null> {
    const pool = this.getPool();
    if (!pool) return null;
    try {
      const refRes = await pool.query<{ empresa_id: number; tenant_database_id: number }>(
        `
          SELECT e.id AS empresa_id, td.id AS tenant_database_id
          FROM empresa e
          JOIN tenant_database td ON td.empresa_id = e.id
          WHERE LOWER(e.codigo_empresa) = LOWER($1)
          ORDER BY td.id DESC
          LIMIT 1
        `,
        [payload.tenantKey],
      );
      if (refRes.rows.length === 0) return null;
      const { empresa_id, tenant_database_id } = refRes.rows[0]!;
      const ins = await pool.query<{ id: number }>(
        `
          INSERT INTO historial_backups (
            empresa_id, tenant_database_id, nombre_archivo, ruta_storage,
            tamano_bytes, estado, fecha_creacion, tipo_backup, solicitado_por, checksum_sha256
          ) VALUES ($1,$2,$3,$4,$5,'DISPONIBLE',NOW(),$6,$7,$8)
          RETURNING id
        `,
        [
          empresa_id,
          tenant_database_id,
          payload.nombreArchivo,
          payload.rutaStorage,
          payload.tamanoBytes,
          payload.tipoBackup,
          payload.solicitadoPor,
          payload.checksumSha256,
        ],
      );
      return ins.rows[0]?.id ?? null;
    } catch (err: any) {
      this.logger.warn(`Error registrando backup en BD SaaS: ${err.message}`);
      return null;
    }
  }

  async markBackupRestored(id: number, solicitadoPor: string): Promise<boolean> {
    const pool = this.getPool();
    if (!pool) return false;
    try {
      const res = await pool.query<{ empresa_id: number }>(
        `UPDATE historial_backups SET estado = 'RESTAURADO' WHERE id = $1 RETURNING empresa_id`,
        [id],
      );
      if (res.rows.length === 0) return false;
      await pool.query(
        `
          INSERT INTO historial_restauraciones (
            empresa_id, backup_id, tipo_restauracion, solicitado_por, estado, fecha_inicio, fecha_fin, detalles
          ) VALUES ($1,$2,'COMPLETA',$3,'COMPLETADO',NOW(),NOW(),'Restauración ejecutada desde consola Super Admin')
        `,
        [res.rows[0]!.empresa_id, id, solicitadoPor],
      );
      return true;
    } catch (err: any) {
      this.logger.warn(`Error marcando backup restaurado en BD SaaS: ${err.message}`);
      return false;
    }
  }

  async deleteBackupById(id: number): Promise<boolean> {
    const pool = this.getPool();
    if (!pool) return false;
    try {
      await pool.query('DELETE FROM historial_restauraciones WHERE backup_id = $1', [id]);
      const res = await pool.query('DELETE FROM historial_backups WHERE id = $1', [id]);
      return (res.rowCount ?? 0) > 0;
    } catch (err: any) {
      this.logger.warn(`Error eliminando backup [${id}] en BD SaaS: ${err.message}`);
      return false;
    }
  }

  async logAudit(entry: {
    tenantKey?: string;
    actor: string;
    tipoOperacion: string;
    modulo: string;
    detalle: string;
    ip?: string;
    resultado?: string;
    severidad?: string;
  }): Promise<void> {
    const pool = this.getPool();
    if (!pool) return;
    try {
      let empresaId: number | null = null;
      if (entry.tenantKey) {
        const empRes = await pool.query<{ id: number }>(
          'SELECT id FROM empresa WHERE LOWER(codigo_empresa) = LOWER($1) LIMIT 1',
          [entry.tenantKey],
        );
        empresaId = empRes.rows[0]?.id ?? null;
      }
      const prevRes = await pool.query<{ hash_actual: string }>(
        'SELECT hash_actual FROM bitacora_auditoria ORDER BY id DESC LIMIT 1',
      );
      const hashPrevio = prevRes.rows[0]?.hash_actual || 'GENESIS';
      const eventoId = crypto.randomUUID();
      const timestamp = new Date().toISOString();
      const hashActual = crypto
        .createHash('sha256')
        .update(`${hashPrevio}|${eventoId}|${timestamp}|${entry.actor}|${entry.tipoOperacion}|${entry.detalle}`)
        .digest('hex');

      await pool.query(
        `
          INSERT INTO bitacora_auditoria (
            evento_id, fecha_hora_utc, empresa_id, codigo_empresa, actor,
            tipo_operacion, modulo, detalle, ip_origen, resultado, hash_previo, hash_actual, severidad
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
        `,
        [
          eventoId,
          timestamp,
          empresaId,
          entry.tenantKey ?? null,
          entry.actor,
          entry.tipoOperacion,
          entry.modulo,
          entry.detalle,
          entry.ip ?? null,
          entry.resultado || 'EXITOSO',
          hashPrevio,
          hashActual,
          entry.severidad || 'INFO',
        ],
      );
    } catch (err: any) {
      this.logger.warn(`Error registrando auditoría en BD SaaS: ${err.message}`);
    }
  }

  async getAppearance(tenantKey: string): Promise<any | null> {
    const pool = this.getPool();
    if (!pool) return null;
    try {
      const res = await pool.query<{ data: any }>(
        'SELECT data FROM saas_tenant_appearance WHERE tenant_key = $1',
        [tenantKey],
      );
      return res.rows[0]?.data ?? null;
    } catch (err: any) {
      this.logger.warn(`Error leyendo apariencia [${tenantKey}] desde BD SaaS: ${err.message}`);
      return null;
    }
  }

  async putAppearance(tenantKey: string, data: unknown, onlyIfAbsent = false): Promise<boolean> {
    const pool = this.getPool();
    if (!pool) return false;
    try {
      const serialized = JSON.stringify(data);
      if (onlyIfAbsent) {
        await pool.query(
          'INSERT INTO saas_tenant_appearance (tenant_key, data, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (tenant_key) DO NOTHING',
          [tenantKey, serialized],
        );
      } else {
        await pool.query(
          'INSERT INTO saas_tenant_appearance (tenant_key, data, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (tenant_key) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()',
          [tenantKey, serialized],
        );
      }
      return true;
    } catch (err: any) {
      this.logger.warn(`Error guardando apariencia [${tenantKey}] en BD SaaS: ${err.message}`);
      return false;
    }
  }

  async listDeviceTokens(): Promise<Array<{
    token: string;
    platform: string;
    id_usuario: number | null;
    tenant: string;
    updatedAt: string;
  }> | null> {
    const pool = this.getPool();
    if (!pool) return null;
    try {
      const res = await pool.query<{
        token: string;
        platform: string;
        id_usuario: number | null;
        tenant: string;
        updated_at: Date;
      }>('SELECT token, platform, id_usuario, tenant, updated_at FROM device_token ORDER BY updated_at DESC');
      return res.rows.map((r) => ({
        token: r.token,
        platform: r.platform,
        id_usuario: r.id_usuario,
        tenant: r.tenant,
        updatedAt: new Date(r.updated_at).toISOString(),
      }));
    } catch (err: any) {
      this.logger.warn(`Error leyendo device_token desde BD SaaS: ${err.message}`);
      return null;
    }
  }

  async upsertDeviceToken(record: {
    token: string;
    platform: string;
    id_usuario?: number | string | null;
    tenant: string;
  }): Promise<boolean> {
    const pool = this.getPool();
    if (!pool) return false;
    try {
      const userId = record.id_usuario !== undefined && record.id_usuario !== null && /^\d+$/.test(String(record.id_usuario))
        ? Number(record.id_usuario)
        : null;
      await pool.query(
        `
          INSERT INTO device_token (token, platform, id_usuario, tenant, updated_at)
          VALUES ($1, $2, $3, $4, NOW())
          ON CONFLICT (token) DO UPDATE SET
            platform = EXCLUDED.platform,
            id_usuario = EXCLUDED.id_usuario,
            tenant = EXCLUDED.tenant,
            updated_at = NOW()
        `,
        [record.token, record.platform, userId, record.tenant],
      );
      return true;
    } catch (err: any) {
      this.logger.warn(`Error guardando device_token en BD SaaS: ${err.message}`);
      return false;
    }
  }

  async deleteDeviceToken(token: string): Promise<void> {
    const pool = this.getPool();
    if (!pool) return;
    await pool.query('DELETE FROM device_token WHERE token = $1', [token]).catch(() => {});
  }
}
