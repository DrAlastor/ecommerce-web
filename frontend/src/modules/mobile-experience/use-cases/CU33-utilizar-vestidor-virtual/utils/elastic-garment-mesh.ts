/**
 * @file elastic-garment-mesh.ts
 * @description Renderizador 2.5D de malla elástica deformable para Realidad Aumentada sin modelos 3D rígidos.
 * Toma la fotografía real de la prenda, elimina fondos claros de estudio automáticamente si no tiene transparencia,
 * y deforma una malla triangular 6x6 anclada a los landmarks de MediaPipe (hombros, caderas y profundidad Z)
 * para adaptarse al movimiento lateral, inclinación y giros del torso en tiempo real.
 */
import type { PoseResult } from '../types/virtual-fitting.types';

export interface PreparedGarmentTexture {
  source: HTMLCanvasElement;
  width: number;
  height: number;
}

const textureCache = new Map<string, Promise<PreparedGarmentTexture | null>>();

/**
 * Carga la imagen de la prenda (con CORS) y limpia suavemente el fondo claro de estudio
 * si la imagen no posee canal alfa transparente.
 */
export function loadPreparedGarmentTexture(imageUrl: string): Promise<PreparedGarmentTexture | null> {
  if (!imageUrl) return Promise.resolve(null);
  if (textureCache.has(imageUrl)) {
    return textureCache.get(imageUrl)!;
  }

  const promise = new Promise<PreparedGarmentTexture | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxDim = 512;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 512) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 512) * scale));

        const offscreen = document.createElement('canvas');
        offscreen.width = w;
        offscreen.height = h;
        const octx = offscreen.getContext('2d', { willReadFrequently: true });
        if (!octx) {
          resolve(null);
          return;
        }
        octx.drawImage(img, 0, 0, w, h);

        // Inspeccionar esquinas para detectar si ya tiene transparencia o fondo claro de estudio
        const imgData = octx.getImageData(0, 0, w, h);
        const data = imgData.data;

        const sampleCorner = (cx: number, cy: number) => {
          const idx = (cy * w + cx) * 4;
          return [data[idx], data[idx + 1], data[idx + 2], data[idx + 3]];
        };
        const corners = [
          sampleCorner(2, 2),
          sampleCorner(w - 3, 2),
          sampleCorner(2, h - 3),
          sampleCorner(w - 3, h - 3),
        ];

        const alreadyTransparent = corners.some((c) => c[3] < 200);
        const bgR = Math.round(corners.reduce((s, c) => s + c[0], 0) / corners.length);
        const bgG = Math.round(corners.reduce((s, c) => s + c[1], 0) / corners.length);
        const bgB = Math.round(corners.reduce((s, c) => s + c[2], 0) / corners.length);
        const isLightStudioBg = !alreadyTransparent && bgR > 215 && bgG > 215 && bgB > 215;

        if (isLightStudioBg) {
          for (let i = 0; i < data.length; i += 4) {
            const dr = data[i] - bgR;
            const dg = data[i + 1] - bgG;
            const db = data[i + 2] - bgB;
            const dist = Math.sqrt(dr * dr + dg * dg + db * db);
            if (dist < 26) {
              data[i + 3] = 0;
            } else if (dist < 58) {
              const alphaRatio = (dist - 26) / 32;
              data[i + 3] = Math.round(data[i + 3] * alphaRatio);
            }
          }
          octx.putImageData(imgData, 0, 0);
        }

        resolve({ source: offscreen, width: w, height: h });
      } catch {
        // Si CORS impide getImageData, usar la imagen directamente en canvas
        const fallbackCanvas = document.createElement('canvas');
        fallbackCanvas.width = img.naturalWidth || 512;
        fallbackCanvas.height = img.naturalHeight || 512;
        const fctx = fallbackCanvas.getContext('2d');
        if (fctx) {
          fctx.drawImage(img, 0, 0, fallbackCanvas.width, fallbackCanvas.height);
          resolve({ source: fallbackCanvas, width: fallbackCanvas.width, height: fallbackCanvas.height });
        } else {
          resolve(null);
        }
      }
    };
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });

  textureCache.set(imageUrl, promise);
  return promise;
}

interface Pt {
  x: number;
  y: number;
}

/**
 * Dibuja un triángulo texturizado mediante transformación afín en Canvas 2D.
 */
function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  p0: Pt, p1: Pt, p2: Pt,
  uv0: Pt, uv1: Pt, uv2: Pt,
) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.closePath();
  ctx.clip();

  const denom = uv0.x * (uv1.y - uv2.y) - uv1.x * (uv0.y - uv2.y) + uv2.x * (uv0.y - uv1.y);
  if (Math.abs(denom) < 1e-5) {
    ctx.restore();
    return;
  }

  const m11 = -(uv0.y * (p2.x - p1.x) - uv1.y * (p2.x - p0.x) + uv2.y * (p1.x - p0.x)) / denom;
  const m12 = (uv0.y * (p2.y - p1.y) - uv1.y * (p2.y - p0.y) + uv2.y * (p1.y - p0.y)) / denom;
  const m21 = (uv0.x * (p2.x - p1.x) - uv1.x * (p2.x - p0.x) + uv2.x * (p1.x - p0.x)) / denom;
  const m22 = -(uv0.x * (p2.y - p1.y) - uv1.x * (p2.y - p0.y) + uv2.x * (p1.y - p0.y)) / denom;
  const dx =
    (uv0.x * (uv2.y * p1.x - uv1.y * p2.x) +
      uv0.y * (uv1.x * p2.x - uv2.x * p1.x) +
      (uv1.y * uv2.x - uv2.y * uv1.x) * p0.x) /
    denom;
  const dy =
    (uv0.x * (uv2.y * p1.y - uv1.y * p2.y) +
      uv0.y * (uv1.x * p2.y - uv2.x * p1.y) +
      (uv1.y * uv2.x - uv2.y * uv1.x) * p0.y) /
    denom;

  ctx.transform(m11, m12, m21, m22, dx, dy);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

/**
 * Renderiza la prenda como una malla elástica 2.5D deformada sobre el torso detectado.
 * Responde a desplazamientos laterales, inclinación de hombros y giros parciales (yaw via Z).
 */
export function drawElasticGarmentMesh(
  ctx: CanvasRenderingContext2D,
  texture: PreparedGarmentTexture,
  pose: PoseResult,
  canvasWidth: number,
  canvasHeight: number,
): void {
  const { leftShoulder: ls, rightShoulder: rs, leftHip: lh, rightHip: rh } = pose;

  // Coordenadas en el canvas reflejado (efecto espejo: x -> 1 - x)
  const sRs: Pt = { x: (1 - rs.x) * canvasWidth, y: rs.y * canvasHeight };
  const sLs: Pt = { x: (1 - ls.x) * canvasWidth, y: ls.y * canvasHeight };
  const sRh: Pt = { x: (1 - rh.x) * canvasWidth, y: rh.y * canvasHeight };
  const sLh: Pt = { x: (1 - lh.x) * canvasWidth, y: lh.y * canvasHeight };

  // Asegurar orden izquierda -> derecha en pantalla
  const topLeft = sRs.x <= sLs.x ? sRs : sLs;
  const topRight = sRs.x <= sLs.x ? sLs : sRs;
  const botLeft = sRh.x <= sLh.x ? sRh : sLh;
  const botRight = sRh.x <= sLh.x ? sLh : sRh;

  const shoulderSpan = Math.max(40, Math.hypot(topRight.x - topLeft.x, topRight.y - topLeft.y));
  const torsoHeight = Math.max(
    shoulderSpan * 1.15,
    ((botLeft.y + botRight.y) / 2 - (topLeft.y + topRight.y) / 2),
  );

  // Estimar giro lateral (yaw) usando la diferencia de profundidad Z de los hombros
  const rawYaw = (ls.z - rs.z) * 2.4;
  const yaw = Math.max(-0.85, Math.min(0.85, rawYaw));

  // Expandir ligeramente el ancho de hombros y caderas para cubrir mangas/costados
  const padX = shoulderSpan * 0.28 * (1 - Math.abs(yaw) * 0.35);
  const padTop = torsoHeight * 0.14;
  const padBottom = torsoHeight * 0.16;

  const tl: Pt = { x: topLeft.x - padX, y: topLeft.y - padTop };
  const tr: Pt = { x: topRight.x + padX, y: topRight.y - padTop };
  const bl: Pt = { x: botLeft.x - padX * 0.85, y: topLeft.y + torsoHeight + padBottom };
  const br: Pt = { x: botRight.x + padX * 0.85, y: topRight.y + torsoHeight + padBottom };

  const cols = 6;
  const rows = 6;
  const grid: Pt[][] = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const rowPts: Pt[] = [];
    const leftEdgeX = tl.x + (bl.x - tl.x) * v;
    const leftEdgeY = tl.y + (bl.y - tl.y) * v;
    const rightEdgeX = tr.x + (br.x - tr.x) * v;
    const rightEdgeY = tr.y + (br.y - tr.y) * v;

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      // Curvatura cilíndrica para simular volumen del pecho/abdomen al girar
      const bulge = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
      const perspectiveShift = yaw * bulge * shoulderSpan * 0.18;
      const archY = -Math.sin(u * Math.PI) * torsoHeight * 0.03 * (1 - v);

      rowPts.push({
        x: leftEdgeX + (rightEdgeX - leftEdgeX) * u + perspectiveShift,
        y: leftEdgeY + (rightEdgeY - leftEdgeY) * u + archY,
      });
    }
    grid.push(rowPts);
  }

  const texW = texture.width;
  const texH = texture.height;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p00 = grid[r][c];
      const p10 = grid[r][c + 1];
      const p01 = grid[r + 1][c];
      const p11 = grid[r + 1][c + 1];

      const uv00: Pt = { x: (c / cols) * texW, y: (r / rows) * texH };
      const uv10: Pt = { x: ((c + 1) / cols) * texW, y: (r / rows) * texH };
      const uv01: Pt = { x: (c / cols) * texW, y: ((r + 1) / rows) * texH };
      const uv11: Pt = { x: ((c + 1) / cols) * texW, y: ((r + 1) / rows) * texH };

      drawTexturedTriangle(ctx, texture.source, p00, p10, p11, uv00, uv10, uv11);
      drawTexturedTriangle(ctx, texture.source, p00, p11, p01, uv00, uv11, uv01);
    }
  }

  // Sombreado direccional sutil al girar para dar volumen 2.5D
  if (Math.abs(yaw) > 0.12) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.clip();

    const grad = ctx.createLinearGradient(tl.x, 0, tr.x, 0);
    const shadowAlpha = Math.min(0.24, Math.abs(yaw) * 0.28);
    if (yaw > 0) {
      grad.addColorStop(0, `rgba(0,0,0,${shadowAlpha})`);
      grad.addColorStop(0.55, 'rgba(0,0,0,0)');
    } else {
      grad.addColorStop(0.45, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${shadowAlpha})`);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(Math.min(tl.x, bl.x), tl.y, Math.max(tr.x, br.x) - Math.min(tl.x, bl.x), Math.max(bl.y, br.y) - tl.y);
    ctx.restore();
  }
}
