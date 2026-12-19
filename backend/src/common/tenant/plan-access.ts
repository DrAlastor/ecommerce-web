import * as fs from 'node:fs';
import * as path from 'node:path';
import { getTenantId } from './tenant-context.js';

export interface PlanAccessEntry {
  activo: boolean;
  ia: boolean;
  ml: boolean;
}

export interface PlanAccessSnapshot {
  /** mapa tenantKey (lowercase) -> código de plan activo */
  tenantPlans: Record<string, string>;
  /** mapa código de plan (uppercase) -> capacidades */
  plans: Record<string, PlanAccessEntry>;
}

const PLAN_ALIASES: Record<string, string> = {
  trial: 'PRUEBA',
  'plan-basic': 'BASICO',
  'plan-enterprise': 'PREMIUM',
  'plan-corporate': 'CORPORATIVO',
  'plan-unlimited': 'EMPRESARIAL',
};

let dbSnapshot: PlanAccessSnapshot | null = null;

/** Actualiza el caché en memoria desde PostgreSQL (`SaaS.planes_suscripcion` + `SaaS.suscripcion`). */
export function setPlanAccessCache(snapshot: PlanAccessSnapshot): void {
  dbSnapshot = snapshot;
}

/** Limpia el caché en memoria (principalmente para pruebas unitarias). */
export function clearPlanAccessCache(): void {
  dbSnapshot = null;
}

export function hasPlanAccessCache(): boolean {
  return dbSnapshot !== null;
}

function normalizePlanCode(raw?: string | null): string {
  const cleaned = (raw || 'PRUEBA').trim();
  return PLAN_ALIASES[cleaned.toLowerCase()] || cleaned.toUpperCase();
}

function readJsonSafe<T>(relativePath: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(path.resolve(relativePath), 'utf8')) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
    throw error;
  }
}

export function tenantCapabilities(): { ia: boolean; ml: boolean } {
  const tenant = getTenantId();
  const normalizedTenant = (tenant || '').toLowerCase();

  // Fuente primaria: caché en memoria alimentado desde PostgreSQL SaaS
  if (dbSnapshot) {
    const raw = dbSnapshot.tenantPlans[normalizedTenant] ?? dbSnapshot.tenantPlans[tenant];
    if (!raw) return { ia: false, ml: false };
    const code = normalizePlanCode(raw);
    const plan = dbSnapshot.plans[code];
    if (!plan || !plan.activo) return { ia: false, ml: false };
    return { ia: Boolean(plan.ia), ml: Boolean(plan.ml) };
  }

  // Fallback local transitorio (solo dev offline / pruebas unitarias sin BD)
  const companies = readJsonSafe<Record<string, { plan_id?: string }>>('data/tenants_company.json', {});
  const plans = readJsonSafe<Array<{ codigo?: string; activo?: boolean; permite_ia_reportes?: boolean; permite_ml_analytics?: boolean }>>('data/saas_plans.json', []);
  const metadata = readJsonSafe<Record<string, { planId?: string }>>('data/tenants_saas_meta.json', {});
  const raw = (metadata[tenant]?.planId || companies[tenant]?.plan_id || 'PRUEBA').trim();
  const code = normalizePlanCode(raw);
  const plan = plans.find((p) => p.codigo === code && p.activo);
  return { ia: Boolean(plan?.permite_ia_reportes), ml: Boolean(plan?.permite_ml_analytics) };
}

export function planAllowsFunction(name: string): boolean {
  const n = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const caps = tenantCapabilities();
  if (/machine|\bml\b|decision|predic|cluster|scenario|neuronal/.test(n)) return caps.ml;
  if (/\bia\b|\bqbe\b|voz|inteligencia artificial/.test(n)) return caps.ia;
  return true;
}
