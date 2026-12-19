import { Inject, Injectable, Optional, forwardRef } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { SaasDbService } from '../../../saas/services/saas-db.service.js';

/** Almacena la apariencia global de todos los tenants en la BD `SaaS` (o en archivo heredado si APPEARANCE_STORAGE != 'postgres'). */
@Injectable()
export class AppearanceStorageService {
  private readonly file = path.resolve(process.cwd(), 'data', 'tenants_appearance.json');
  private readonly postgres = process.env.APPEARANCE_STORAGE === 'postgres';

  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(forwardRef(() => SaasDbService)) private readonly saasDb?: SaasDbService,
  ) {
    if (process.env.APPEARANCE_STORAGE && !['file', 'postgres'].includes(process.env.APPEARANCE_STORAGE)) {
      throw new Error('APPEARANCE_STORAGE debe ser file o postgres');
    }
  }

  private readFile(): Record<string, any> {
    if (!fs.existsSync(this.file)) return {};
    const data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Archivo de apariencias inválido');
    return data;
  }

  private writeFile(data: Record<string, any>): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const temporary = `${this.file}.${randomUUID()}.tmp`;
    try {
      fs.writeFileSync(temporary, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(temporary, this.file);
    } finally {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  }

  private central() {
    return this.prisma.getClientForTenant('dressly');
  }

  async get(key: string): Promise<any | null> {
    if (!this.postgres) return this.readFile()[key] ?? null;
    if (this.saasDb) {
      return this.saasDb.getAppearance(key);
    }
    const rows = await this.central().$queryRaw<Array<{ data: any }>>`
      SELECT data FROM saas_tenant_appearance WHERE tenant_key = ${key}
    `;
    return rows[0]?.data ?? null;
  }

  async put(key: string, data: unknown, onlyIfAbsent = false): Promise<void> {
    if (!this.postgres) {
      const all = this.readFile();
      if (!onlyIfAbsent || !Object.hasOwn(all, key)) {
        all[key] = data;
        this.writeFile(all);
      }
      return;
    }
    if (this.saasDb) {
      await this.saasDb.putAppearance(key, data, onlyIfAbsent);
      return;
    }
    const serialized = JSON.stringify(data);
    if (onlyIfAbsent) {
      await this.central().$executeRaw`
        INSERT INTO saas_tenant_appearance (tenant_key, data) VALUES (${key}, ${serialized}::jsonb)
        ON CONFLICT (tenant_key) DO NOTHING
      `;
      return;
    }
    await this.central().$executeRaw`
      INSERT INTO saas_tenant_appearance (tenant_key, data) VALUES (${key}, ${serialized}::jsonb)
      ON CONFLICT (tenant_key) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
    `;
  }
}
