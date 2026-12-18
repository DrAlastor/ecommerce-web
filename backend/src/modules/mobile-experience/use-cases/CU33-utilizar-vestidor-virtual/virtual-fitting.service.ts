/**
 * @caso-de-uso CU25 — Utilizar vestidor virtual
 * @subsistema Experiencia Móvil
 * @capa Control/Service de dominio — Backend
 * @responsabilidad Ejecuta las reglas del negocio y coordina persistencia, auditoría e integraciones del caso de uso.
 * @secuencia Cliente -> vestidor virtual -> controlador de experiencia -> servicios de cámara y renderizado -> Producto/Variante/Recursos 3D.
 */
import { Injectable, NotFoundException, BadRequestException, ServiceUnavailableException, Logger } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { safeFetchGarmentImage } from './safe-image-fetch.js';
import type {
  ArVariantDto,
  ArVariantDetailDto,
  ArVariantsResponseDto,
  TryOnPhotoDto,
} from './dto/virtual-fitting.dto.js';

@Injectable()
export class VirtualFittingService {
  private readonly logger = new Logger(VirtualFittingService.name);
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Obtiene los datos de una variante específica para el vestidor virtual.
   * Valida que el producto y la variante estén activos y que la variante
   * disponga de un modelo 3D (RN-M6-05, RN-M6-06).
   */
  async getVariantForFitting(variantId: number): Promise<ArVariantDetailDto> {
    const variant = await this.prisma.producto_variante.findFirst({
      where: {
        id_producto_variante: variantId,
        estado: 'activo',
        modelo_3d_url: { not: null },
        producto: { estado: 'activo' },
      },
      include: {
        talla: true,
        color: true,
        producto: {
          include: {
            categoria: true,
            promocion_producto: {
              include: { promocion: true },
            },
          },
        },
        inventario_sucursal: true,
      },
    });

    if (!variant) {
      throw new NotFoundException(
        'La variante solicitada no existe, no está activa o no dispone de modelo 3D para el vestidor virtual.',
      );
    }

    const precioBase = Number(variant.producto.precio_base);
    const { tieneDescuento, descuentoPorcentaje, precioFinal, precioVariante } =
      this.calcularPrecios(precioBase, Number(variant.precio_adicional), variant.producto.promocion_producto);

    const totalStock = variant.inventario_sucursal.reduce(
      (sum, inv) => sum + inv.stock_disponible, 0,
    );

    return {
      id_producto_variante: variant.id_producto_variante,
      sku: variant.sku,
      precio_variante: precioVariante,
      precio_final: precioFinal,
      tiene_descuento: tieneDescuento,
      descuento_porcentaje: descuentoPorcentaje,
      modelo_3d_url: variant.modelo_3d_url!,
      imagen_url: variant.imagen_url,
      estado: variant.estado,
      talla: { id_talla: variant.talla.id_talla, codigo: variant.talla.codigo },
      color: {
        id_color: variant.color.id_color,
        nombre: variant.color.nombre,
        codigo_hex: variant.color.codigo_hex,
      },
      total_stock: totalStock,
      producto: {
        id_producto: variant.producto.id_producto,
        nombre: variant.producto.nombre,
        descripcion: variant.producto.descripcion,
        precio_base: precioBase,
        categoria: variant.producto.categoria.nombre,
      },
    };
  }

  /**
   * Obtiene todas las variantes de un producto compatibles con RA.
   * Solo retorna variantes activas con modelo_3d_url != null.
   */
  async getArVariantsByProduct(productId: number): Promise<ArVariantsResponseDto> {
    const product = await this.prisma.producto.findFirst({
      where: {
        id_producto: productId,
        estado: 'activo',
      },
      include: {
        categoria: true,
        promocion_producto: {
          include: { promocion: true },
        },
        producto_variante: {
          where: {
            estado: 'activo',
          },
          include: {
            talla: true,
            color: true,
            inventario_sucursal: true,
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException(
        `El producto #${productId} no existe o no se encuentra activo.`,
      );
    }

    const normalizedCatAndName = `${product.categoria.nombre} ${product.nombre}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const esNoPrenda =
      product.categoria.id_categoria === 2 ||
      /accesorio|bolso|cartera|mochila|clutch|tote|zapato|zapatilla|sandalia|mocasin|calzado|bota|gafa|lente|cinturon|gorra|sombrero|reloj|joya/.test(
        normalizedCatAndName,
      );
    if (esNoPrenda) {
      throw new BadRequestException(
        'El vestidor virtual está disponible únicamente para prendas de vestir (no accesorios, bolsos ni calzado).',
      );
    }

    const arVariants = product.producto_variante.filter((v) => Boolean(v.modelo_3d_url));
    const imageVariants = product.producto_variante.filter((v) => Boolean(v.imagen_url));
    const usableVariants = arVariants.length > 0
      ? arVariants
      : imageVariants.length > 0
        ? imageVariants
        : product.producto_variante;

    if (usableVariants.length === 0) {
      throw new BadRequestException(
        'Este producto no dispone de variantes activas para el vestidor virtual.',
      );
    }

    const precioBase = Number(product.precio_base);

    const tallasMap = new Map<number, { id_talla: number; codigo: string }>();
    const coloresMap = new Map<number, { id_color: number; nombre: string; codigo_hex: string | null }>();

    const variantes: ArVariantDto[] = usableVariants.map((v) => {
      const { tieneDescuento, descuentoPorcentaje, precioFinal, precioVariante } =
        this.calcularPrecios(precioBase, Number(v.precio_adicional), product.promocion_producto);

      const totalStock = v.inventario_sucursal.reduce(
        (sum, inv) => sum + inv.stock_disponible, 0,
      );

      tallasMap.set(v.talla.id_talla, { id_talla: v.talla.id_talla, codigo: v.talla.codigo });
      coloresMap.set(v.color.id_color, {
        id_color: v.color.id_color,
        nombre: v.color.nombre,
        codigo_hex: v.color.codigo_hex,
      });

      return {
        id_producto_variante: v.id_producto_variante,
        sku: v.sku,
        precio_variante: precioVariante,
        precio_final: precioFinal,
        tiene_descuento: tieneDescuento,
        descuento_porcentaje: descuentoPorcentaje,
        modelo_3d_url: v.modelo_3d_url || '',
        imagen_url: v.imagen_url,
        estado: v.estado,
        talla: { id_talla: v.talla.id_talla, codigo: v.talla.codigo },
        color: { id_color: v.color.id_color, nombre: v.color.nombre, codigo_hex: v.color.codigo_hex },
        total_stock: totalStock,
      };
    });

    return {
      producto: {
        id_producto: product.id_producto,
        nombre: product.nombre,
        descripcion: product.descripcion,
        precio_base: precioBase,
        categoria: product.categoria.nombre,
      },
      variantes,
      tallas_disponibles: Array.from(tallasMap.values()),
      colores_disponibles: Array.from(coloresMap.values()),
    };
  }

  /**
   * Registra una interacción de tipo vestidor_virtual en CLIENTE_INTERACCION_IA.
   * No almacena imágenes ni video (RN-M6-11, RN-M6-17).
   */
  async registerInteraction(clienteId: number, productoId: number): Promise<{ registered: boolean }> {
    // Verificar que el producto existe y está activo
    const product = await this.prisma.producto.findFirst({
      where: { id_producto: productoId, estado: 'activo' },
    });

    if (!product) {
      throw new NotFoundException(`El producto #${productoId} no existe o no está activo.`);
    }

    // Verificar que el cliente existe
    const cliente = await this.prisma.cliente.findFirst({
      where: { id_cliente: clienteId },
    });

    if (!cliente) {
      throw new NotFoundException('Cliente no encontrado.');
    }

    // Obtener siguiente ID (autoincremento manual, patrón existente en CU12)
    const max = await this.prisma.cliente_interaccion_ia.aggregate({
      _max: { id_cliente_interaccion_ia: true },
    });
    const nextId = (max._max.id_cliente_interaccion_ia || 0) + 1;

    await this.prisma.cliente_interaccion_ia.create({
      data: {
        id_cliente_interaccion_ia: nextId,
        tipo_interaccion: 'vestidor_virtual',
        id_cliente: clienteId,
        id_producto: productoId,
      },
    });

    return { registered: true };
  }

  /**
   * Prueba virtual de prenda mediante fotografía utilizando Google Gemini (Nano Banana: gemini-2.5-flash-image).
   */
  async tryOnPhoto(dto: TryOnPhotoDto): Promise<{
    resultImageUrl: string;
    modelUsed: string;
    category: string;
  }> {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();

    let garmentImageUrl = dto.garmentImage?.trim() || '';
    let detectedCategoryName = dto.category?.trim() || '';
    let garmentDescription = 'fashion garment';

    if (dto.variantId) {
      const variant = await this.prisma.producto_variante.findFirst({
        where: { id_producto_variante: dto.variantId, estado: 'activo' },
        include: {
          color: true,
          talla: true,
          producto: {
            include: {
              categoria: true,
            },
          },
        },
      });
      if (variant) {
        garmentImageUrl = variant.imagen_url || garmentImageUrl;
        detectedCategoryName =
          detectedCategoryName || variant.producto?.categoria?.nombre || '';
        const colorName = variant.color?.nombre ? ` (${variant.color.nombre})` : '';
        garmentDescription = `${variant.producto?.nombre || garmentDescription}${colorName}`;
      }
    }

    if ((!garmentImageUrl || !detectedCategoryName) && dto.productId) {
      const product = await this.prisma.producto.findFirst({
        where: { id_producto: dto.productId, estado: 'activo' },
        include: {
          categoria: true,
          producto_variante: {
            where: { estado: 'activo', imagen_url: { not: null } },
            take: 1,
          },
        },
      });
      if (product) {
        garmentImageUrl =
          garmentImageUrl || product.producto_variante?.[0]?.imagen_url || '';
        detectedCategoryName = detectedCategoryName || product.categoria?.nombre || '';
        garmentDescription = product.nombre || garmentDescription;
      }
    }

    if (!garmentImageUrl) {
      throw new BadRequestException(
        'No se encontró una imagen de prenda válida para realizar la prueba virtual.',
      );
    }

    const catNorm = detectedCategoryName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    let categoryLabel: 'tops' | 'bottoms' | 'one-pieces' | 'auto' = 'auto';
    if (/vestido|enterizo|mono|dress|one-piece/.test(catNorm)) {
      categoryLabel = 'one-pieces';
    } else if (/pantalon|jean|falda|short|jogger|legging|bottom/.test(catNorm)) {
      categoryLabel = 'bottoms';
    } else if (/camisa|blusa|top|polera|camiseta|chaqueta|abrigo|sueter|saco|hoodie|chompa/.test(catNorm)) {
      categoryLabel = 'tops';
    }

    const personParsed = await this.resolveImageToInlineData(dto.personImage);
    const garmentParsed = await this.resolveImageToInlineData(garmentImageUrl);

    if (!personParsed || !garmentParsed) {
      throw new BadRequestException(
        'No se pudieron leer las imágenes de la persona o de la prenda.',
      );
    }

    let lastError = '';

    // 1. Intentar primero con IDM-VTON gratuito (Hugging Face Spaces, probando varios mirrors)
    const hfSpaces = [
      'https://yisol-idm-vton.hf.space',
      'https://nymbo-virtual-try-on.hf.space',
    ];
    for (const spaceUrl of hfSpaces) {
      try {
        const resultDataUrl = await this.runIdmVtonTryOn(
          spaceUrl,
          personParsed,
          garmentParsed,
          garmentDescription,
        );
        if (resultDataUrl) {
          return {
            resultImageUrl: resultDataUrl,
            modelUsed: 'IDM-VTON (Try-On IA)',
            category: categoryLabel,
          };
        }
      } catch (err: any) {
        lastError = err?.message || 'Error en IDM-VTON';
        this.logger.warn(`IDM-VTON (${spaceUrl}) falló: ${lastError}`);
      }
    }

    // 2. Respaldo con Google Gemini si GEMINI_API_KEY está configurada y tiene cuota
    if (geminiKey) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const geminiRes = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Virtual try-on task: Place the exact clothing item (${garmentDescription}) from the second image onto the person in the first image. Keep the person's face, identity, hair, body pose, skin tone, and background intact, adjusting natural fabric folds, shadows, and fit realistically.`,
                },
                { inlineData: personParsed },
                { inlineData: garmentParsed },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ['TEXT', 'IMAGE'],
          },
        }),
        signal: AbortSignal.timeout(90000),
      });

      if (geminiRes.ok) {
        const gData = (await geminiRes.json()) as any;
        const parts: any[] = gData?.candidates?.[0]?.content?.parts || [];
        const imagePart = parts.find((p) => p?.inlineData?.data);
        if (imagePart?.inlineData?.data) {
          const mime = imagePart.inlineData.mimeType || 'image/png';
          return {
            resultImageUrl: `data:${mime};base64,${imagePart.inlineData.data}`,
            modelUsed: 'gemini-2.5-flash-image',
            category: categoryLabel,
          };
        }
      } else {
        const errJson = await geminiRes.json().catch(() => null);
        const msg = errJson?.error?.message || `HTTP ${geminiRes.status}`;
        this.logger.warn(`Gemini fallback (${geminiRes.status}): ${msg}`);
      }
    }

    throw new ServiceUnavailableException(
      lastError ||
        'No se pudo procesar la prueba virtual en este momento. Intenta de nuevo en unos segundos.',
    );
  }

  private async runIdmVtonTryOn(
    baseUrl: string,
    person: { mimeType: string; data: string },
    garment: { mimeType: string; data: string },
    garmentDescription: string,
  ): Promise<string> {
    const hfToken = process.env.HF_TOKEN?.trim();
    const authHeaders: Record<string, string> = hfToken
      ? { Authorization: `Bearer ${hfToken}` }
      : {};

    const uploadFile = async (
      item: { mimeType: string; data: string },
      filename: string,
    ) => {
      const buf = Buffer.from(item.data, 'base64');
      const form = new FormData();
      form.append('files', new Blob([buf], { type: item.mimeType }), filename);
      const upRes = await fetch(`${baseUrl}/upload`, {
        method: 'POST',
        headers: authHeaders,
        body: form,
        signal: AbortSignal.timeout(30000),
      });
      if (!upRes.ok) {
        throw new Error(`Upload IDM-VTON HTTP ${upRes.status}`);
      }
      const paths = (await upRes.json()) as string[];
      const remotePath = paths?.[0];
      if (!remotePath) throw new Error('Upload IDM-VTON sin ruta');
      return {
        path: remotePath,
        url: `${baseUrl}/file=${remotePath}`,
        orig_name: filename,
        mime_type: item.mimeType,
        meta: { _type: 'gradio.FileData' },
      };
    };

    const [persFile, garmFile] = await Promise.all([
      uploadFile(person, 'person.jpg'),
      uploadFile(garment, 'garment.png'),
    ]);

    const callRes = await fetch(`${baseUrl}/call/tryon`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [
          { background: persFile, layers: [], composite: null },
          garmFile,
          garmentDescription || 'fashion garment',
          true,
          false,
          30,
          42,
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!callRes.ok) {
      throw new Error(`Call IDM-VTON HTTP ${callRes.status}`);
    }

    const { event_id } = (await callRes.json()) as { event_id?: string };
    if (!event_id) {
      throw new Error('IDM-VTON no devolvió event_id');
    }

    const sseRes = await fetch(`${baseUrl}/call/tryon/${event_id}`, {
      headers: authHeaders,
      signal: AbortSignal.timeout(110000),
    });
    if (!sseRes.ok) {
      throw new Error(`Resultado IDM-VTON HTTP ${sseRes.status}`);
    }

    const sseText = await sseRes.text();
    const lines = sseText.split('\n');
    let eventType = '';
    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventType = line.slice(6).trim();
      } else if (line.startsWith('data:') && eventType === 'complete') {
        const jsonStr = line.slice(5).trim();
        const payload = JSON.parse(jsonStr) as Array<{ url?: string }>;
        const outUrl = payload?.[0]?.url;
        if (!outUrl) break;

        const imgRes = await fetch(outUrl, { headers: authHeaders, signal: AbortSignal.timeout(30000) });
        if (!imgRes.ok) throw new Error(`Descarga resultado HTTP ${imgRes.status}`);
        const mime = (imgRes.headers.get('content-type') || 'image/png').split(';')[0];
        const outBuf = Buffer.from(await imgRes.arrayBuffer());
        return `data:${mime};base64,${outBuf.toString('base64')}`;
      } else if (line.startsWith('data:') && eventType === 'error') {
        const rawErr = line.slice(5).trim();
        if (rawErr === 'null' || !rawErr) {
          throw new Error(
            'La cuota gratuita temporal de GPU en Hugging Face se agotó. Intenta en unos minutos o configura HF_TOKEN gratuito en .env.',
          );
        }
        throw new Error(`IDM-VTON error: ${rawErr}`);
      }
    }

    throw new Error('IDM-VTON no completó la generación de la imagen.');
  }

  async streamGarmentImage(url: string, res: any): Promise<void> {
    if (!url || !/^https?:\/\//i.test(url)) {
      res.status(400).send('URL de imagen inválida');
      return;
    }
    try {
      const { buffer, contentType } = await safeFetchGarmentImage(url, 15000);
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buffer);
    } catch (error: any) {
      if (typeof error?.status === 'number') {
        res.status(error.status).send('No se pudo obtener la imagen');
        return;
      }
      if (/inválida|autorizado|permitid|credenciales|rasterizada|tamaño/i.test(error?.message || '')) {
        res.status(400).send(error.message);
        return;
      }
      res.status(502).send('Error al descargar la imagen de la prenda');
    }
  }

  private async resolveImageToInlineData(
    imageInput: string,
  ): Promise<{ mimeType: string; data: string } | null> {
    if (!imageInput) return null;
    if (imageInput.startsWith('data:')) {
      const match = imageInput.match(/^data:([^;]+);base64,(.+)$/);
      if (!match) return null;
      return { mimeType: match[1], data: match[2] };
    }
    try {
      const { buffer, contentType } = await safeFetchGarmentImage(imageInput, 20000);
      return { mimeType: contentType, data: buffer.toString('base64') };
    } catch (error: any) {
      this.logger.warn(`Imagen remota rechazada o no disponible: ${error?.message || 'error'}`);
      return null;
    }
  }

  /* ───────────────── Helpers privados ───────────────── */

  /**
   * Calcula precios considerando la promoción activa del producto.
   * Reutiliza la misma lógica de product-detail.service.ts.
   */
  private calcularPrecios(
    precioBase: number,
    precioAdicional: number,
    promocionProducto: Array<{ promocion: any }>,
  ) {
    const now = new Date();
    const activePromo = promocionProducto
      .map((pp) => pp.promocion)
      .find(
        (p: any) =>
          p.estado === 'activo' &&
          new Date(p.fecha_inicio) <= now &&
          new Date(p.fecha_fin) >= now,
      );

    const tieneDescuento = Boolean(activePromo);
    let descuentoPorcentaje = 0;

    if (activePromo) {
      if (activePromo.tipo_descuento === 'porcentaje') {
        descuentoPorcentaje = Number(activePromo.valor_descuento);
      } else {
        descuentoPorcentaje =
          precioBase > 0
            ? Math.round((Number(activePromo.valor_descuento) / precioBase) * 100)
            : 0;
      }
    }

    const precioVariante = Math.round((precioBase + precioAdicional) * 100) / 100;
    const precioFinal = tieneDescuento
      ? activePromo?.tipo_descuento === 'porcentaje'
        ? Math.round(precioVariante * (1 - descuentoPorcentaje / 100) * 100) / 100
        : Math.max(Math.round((precioVariante - Number(activePromo?.valor_descuento || 0)) * 100) / 100, 0)
      : precioVariante;

    return { tieneDescuento, descuentoPorcentaje, precioFinal, precioVariante };
  }
}
