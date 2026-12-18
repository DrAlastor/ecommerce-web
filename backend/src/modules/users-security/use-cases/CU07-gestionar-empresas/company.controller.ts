import { Controller, Get, Post, Put, Body, Param, Query, UseGuards, Req, Ip, ForbiddenException } from '@nestjs/common';
import { JwtAuthGuard } from '../../shared/guards/jwt-auth.guard.js';
import { FunctionGuard } from '../../shared/guards/function.guard.js';
import { FunctionRequired } from '../../shared/decorators/function-required.decorator.js';
import { SaasSuperAdminGuard } from '../../../saas/guards/saas-superadmin.guard.js';
import { getTenantId } from '../../../../common/tenant/tenant-context.js';
import { CompanyService } from './company.service.js';
import { UpdateCompanyDto, RegisterCompanyDto } from './dto/company.dto.js';

function normalizeTenantSlug(value?: string): string {
  const normalized = (value || '').toLowerCase().trim();
  if (normalized === 'subversive' || normalized === 'subversive-urban') return 'urbanly';
  if (normalized === 'aura') return 'aura-sport';
  if (normalized === 'fashionstore') return 'dressly';
  return normalized;
}

@Controller('users-security/company')
export class CompanyController {
  constructor(private readonly companyService: CompanyService) {}

  /**
   * Endpoint público para registro y aprovisionamiento automático de una nueva empresa (Tenant)
   * desde la Landing Page de Planes del SaaS. Aprovisiona su base de datos física y usuario administrador.
   */
  @Post('register')
  registerCompany(@Body() dto: RegisterCompanyDto, @Ip() ip: string) {
    return this.companyService.registerCompany(dto, ip);
  }

  /**
   * Endpoint público para que la vitrina de la tienda obtenga los datos corporativos del tenant.
   */
  @Get('public')
  async getPublicCompanies() {
    const companies = await this.companyService.listAllCompanies();
    return companies.filter(c => c.estado?.toUpperCase() === 'ACTIVO').map(c => ({
      codigo_empresa: c.codigo_empresa, nombre_comercial: c.nombre_comercial,
      logo_url: c.logo_url || '',
    }));
  }

  @Get('public/:tenant')
  getPublicCompany(@Param('tenant') tenant: string) {
    return this.companyService.getCompanyInfo(tenant);
  }

  /**
   * Endpoint administrativo exclusivo de Super Admin para listar todas las empresas registradas.
   */
  @Get('all')
  @UseGuards(SaasSuperAdminGuard)
  listAllCompanies() {
    return this.companyService.listAllCompanies();
  }

  /**
   * Endpoint administrativo protegido para obtener los datos de la empresa actual del tenant.
   * Nunca permite consultar datos de otro tenant distinto al contexto JWT autenticado.
   */
  @Get()
  @UseGuards(JwtAuthGuard, FunctionGuard)
  @FunctionRequired('Gestionar empresas', 'Lectura')
  getCompany(@Query('tenant') tenant: string | undefined, @Req() req: any, @Ip() ip: string) {
    const activeTenant = getTenantId();
    if (tenant && normalizeTenantSlug(tenant) !== activeTenant) {
      throw new ForbiddenException('No tienes permisos para consultar otra empresa.');
    }
    const userId = req.user?.id_usuario;
    return this.companyService.getCompanyInfo(activeTenant, userId, ip);
  }

  /**
   * Endpoint administrativo protegido para actualizar los datos corporativos del tenant.
   * Nunca permite modificar datos ni aprovisionar otro tenant distinto al contexto JWT autenticado.
   */
  @Put()
  @UseGuards(JwtAuthGuard, FunctionGuard)
  @FunctionRequired('Gestionar empresas', 'Edicion')
  updateCompany(
    @Body() dto: UpdateCompanyDto,
    @Query('tenant') tenant: string | undefined,
    @Req() req: any,
    @Ip() ip: string,
  ) {
    const activeTenant = getTenantId();
    if (tenant && normalizeTenantSlug(tenant) !== activeTenant) {
      throw new ForbiddenException('No tienes permisos para modificar otra empresa.');
    }
    if (dto.codigo_empresa && normalizeTenantSlug(dto.codigo_empresa) !== activeTenant) {
      throw new ForbiddenException('No tienes permisos para modificar otra empresa.');
    }
    const userId = req.user?.id_usuario;
    return this.companyService.updateCompany({ ...dto, codigo_empresa: activeTenant }, activeTenant, userId, ip, false);
  }
}
