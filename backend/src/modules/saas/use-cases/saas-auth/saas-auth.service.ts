import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { SaasLoginDto, SaasLoginResponse, SaasUserPayload } from './saas-auth.dto.js';
import { BitacoraService } from '../../../users-security/shared/services/bitacora.service.js';
import { SaasDbService } from '../../services/saas-db.service.js';

@Injectable()
export class SaasAuthService {
  private readonly logger = new Logger(SaasAuthService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly saasDb: SaasDbService,
    private readonly bitacoraService: BitacoraService,
  ) {}

  /**
   * Consulta el usuario maestro directamente en PostgreSQL ('SaaS.usuario_master').
   * Sin respaldo local ni credenciales hardcodeadas (fail-closed).
   */
  private async findUserInSaaSDatabase(email: string) {
    return this.saasDb.findMasterUserByEmail(email);
  }

  async login(dto: SaasLoginDto, ip?: string): Promise<SaasLoginResponse> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const user = await this.findUserInSaaSDatabase(normalizedEmail);
    if (!user) {
      this.logger.warn(`Intento fallido de login Super Admin: correo no encontrado [${normalizedEmail}]`);
      throw new UnauthorizedException('Credenciales maestras inválidas');
    }

    if (!user.activo) {
      throw new UnauthorizedException('La cuenta de Super Administrador está inactiva');
    }

    if (user.rolGlobal !== 'SUPER_ADMIN') {
      throw new UnauthorizedException('La cuenta no posee rol de Super Administrador');
    }

    let isValid = false;
    try {
      isValid = Boolean(user.passwordHash) && (await bcrypt.compare(dto.password, user.passwordHash));
    } catch {
      isValid = false;
    }

    if (!isValid) {
      this.logger.warn(`Intento fallido de login Super Admin: contraseña errónea [${normalizedEmail}]`);
      throw new UnauthorizedException('Credenciales maestras inválidas');
    }

    const payload: SaasUserPayload = {
      id: user.id,
      nombre: user.nombre,
      apellido: user.apellido,
      email: user.email,
      rolGlobal: 'SUPER_ADMIN',
      activo: true,
    };

    const accessToken = this.jwtService.sign(
      {
        sub: user.id,
        email: user.email,
        nombre: `${user.nombre} ${user.apellido}`,
        role: 'SUPER_ADMIN',
        isSuperAdmin: true,
      },
      { expiresIn: '24h' },
    );

    if (ip) {
      await this.bitacoraService.logAction(
        'Inicio de Sesión Super Admin',
        `Acceso a consola SaaS: ${user.email}`,
        user.id,
        ip,
      );
    }

    return {
      accessToken,
      user: payload,
      expiresIn: '24h',
    };
  }

  async validateToken(token: string): Promise<SaasUserPayload> {
    try {
      const decoded = this.jwtService.verify(token);
      if (decoded?.role !== 'SUPER_ADMIN' || decoded?.isSuperAdmin !== true || !decoded?.email) {
        throw new UnauthorizedException('El token no corresponde a una sesión de Super Administrador');
      }
      const user = await this.findUserInSaaSDatabase(decoded.email);
      if (!user || !user.activo || user.rolGlobal !== 'SUPER_ADMIN') {
        throw new UnauthorizedException('Token inválido o cuenta inactiva');
      }
      return {
        id: user.id,
        nombre: user.nombre,
        apellido: user.apellido,
        email: user.email,
        rolGlobal: 'SUPER_ADMIN',
        activo: user.activo,
      };
    } catch {
      throw new UnauthorizedException('Token de sesión expirado o inválido');
    }
  }
}
