/**
 * @caso-de-uso CU24 — Registrar venta presencial
 * @subsistema Ventas, Pagos y Compras
 * @capa Control (API REST) — Backend
 * @responsabilidad Recibe la solicitud HTTP, aplica guardas o validaciones y delega la lógica al servicio del caso de uso.
 * @secuencia Cajero -> punto de venta -> controlador de ventas -> servicio transaccional -> Venta/DetalleVenta/Pago/Inventario.
 */
import {
  Body,
  Controller,
  Get,
  Ip,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../../users-security/shared/guards/jwt-auth.guard.js';
import { FunctionGuard } from '../../../users-security/shared/guards/function.guard.js';
import { FunctionRequired } from '../../../users-security/shared/decorators/function-required.decorator.js';
import { PresentialSaleService } from './presential-sale.service.js';
import { CreatePresentialSaleDto } from './dto/create-presential-sale.dto.js';
import { QueryPOSProductsDto } from './dto/query-pos-products.dto.js';

@Controller('sales-billing/pos')
@UseGuards(JwtAuthGuard, FunctionGuard)
export class PresentialSaleController {
  constructor(private readonly posService: PresentialSaleService) {}

  /**
   * Obtiene las sucursales autorizadas para el cajero en turno
   * GET /api/sales-billing/pos/branches
   */
  @Get('branches')
  @FunctionRequired('Registrar venta presencial', 'Lectura')
  async getBranches(@Req() req: any) {
    return this.posService.getCashierBranches(req.user);
  }

  /**
   * Consulta productos con existencias locales en la sucursal seleccionada
   * GET /api/sales-billing/pos/products
   */
  @Get('products')
  @FunctionRequired('Registrar venta presencial', 'Lectura')
  async getProducts(@Query() query: QueryPOSProductsDto) {
    return this.posService.getPOSProducts(query);
  }

  /**
   * Búsqueda ágil de clientes por CI, NIT o nombre para el mostrador
   * GET /api/sales-billing/pos/clients?search=...
   */
  @Get('clients')
  @FunctionRequired('Registrar venta presencial', 'Lectura')
  async searchClients(@Query('search') search: string) {
    return this.posService.searchClients(search);
  }

  /**
   * Registra una venta presencial directa en mostrador con cobro y facturación
   * POST /api/sales-billing/pos/sales
   */
  @Post('sales')
  @FunctionRequired('Registrar venta presencial', 'Edicion')
  async registerSale(
    @Req() req: any,
    @Body() dto: CreatePresentialSaleDto,
    @Ip() ip: string,
  ) {
    return this.posService.registerPresentialSale(req.user, dto, ip);
  }

  /**
   * Genera un link/sesión de cobro Stripe para terminal o cliente en mostrador
   * POST /api/sales-billing/pos/stripe-session
   */
  @Post('stripe-session')
  @FunctionRequired('Registrar venta presencial', 'Edicion')
  async createStripeSession(@Body() body: { total: number; sucursalNombre?: string; clienteNombre?: string }) {
    return this.posService.createPOSStripeSession(body);
  }

  /**
   * Consulta el historial de ventas presenciales y digitales
   * GET /api/sales-billing/pos/history
   */
  @Get('history')
  @FunctionRequired('Registrar venta presencial', 'Lectura')
  async getHistory(
    @Req() req: any,
    @Query('id_sucursal') id_sucursal?: string,
    @Query('search') search?: string,
    @Query('tipo_venta') tipo_venta?: string,
    @Query('limit') limit?: string,
  ) {
    return this.posService.getSalesHistory(req.user, {
      id_sucursal: id_sucursal ? Number(id_sucursal) : undefined,
      search,
      tipo_venta,
      limit: limit ? Number(limit) : 50,
    });
  }
}

