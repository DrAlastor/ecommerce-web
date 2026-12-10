/**
 * @caso-de-uso CU25 — Utilizar vestidor virtual
 * @subsistema Experiencia Móvil
 * @capa Soporte del caso de uso — Frontend web
 * @responsabilidad Renderizador anatómico Canvas 2D para TODAS las prendas de vestir
 *                  (Dressly, Urbanly, Aura-Sport y nuevas tiendas), adaptado a tipo de prenda,
 *                  color real (codigo_hex), talla (ajuste/holgura) y movimiento corporal.
 */
import type { PoseResult } from '../types/virtual-fitting.types';

export type DynamicGarmentStyle = 'manga-larga' | 'manga-corta' | 'sin-mangas';

export type GarmentKind =
  | 'blouse'
  | 'sweetheart'
  | 'knit'
  | 'oversize-tee'
  | 'dryfit-tee'
  | 'sports-bra'
  | 'hoodie'
  | 'bomber'
  | 'windbreaker'
  | 'coat'
  | 'kimono'
  | 'vest'
  | 'set-shirt'
  | 'cargo'
  | 'wide-pants'
  | 'skirt'
  | 'leggings'
  | 'shorts'
  | 'slip-dress'
  | 'night-dress'
  | 'shirt-dress'
  | 'hoodie-dress';

interface Point {
  x: number;
  y: number;
}

export interface DrawGarmentOptions {
  pose: PoseResult;
  style: DynamicGarmentStyle;
  color: string;
  colorName?: string;
  tallaCode?: string;
  productName?: string;
  category?: string;
  modelUrl?: string | null;
  width: number;
  height: number;
}

const LANDMARK = {
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

export function resolveGarmentKind(
  modelUrl?: string | null,
  productName?: string,
  category?: string,
): GarmentKind {
  const text = `${productName || ''} ${category || ''} ${modelUrl || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // Vestidos
  if (text.includes('vestido') || text.includes('dress')) {
    if (text.includes('hoodie') || text.includes('fleece')) return 'hoodie-dress';
    if (text.includes('camisero') || text.includes('lino') || text.includes('abullonada')) return 'shirt-dress';
    if (text.includes('halter') || text.includes('noche') || text.includes('vestido_noche')) return 'night-dress';
    return 'slip-dress';
  }

  // Inferiores (Pantalones, Cargo, Jeans, Faldas, Shorts, Leggings)
  if (text.includes('falda') || text.includes('skirt')) return 'skirt';
  if (text.includes('short')) return 'shorts';
  if (text.includes('legging') || text.includes('malla') || text.includes('compresion')) return 'leggings';
  if (text.includes('cargo') || text.includes('parachute')) return 'cargo';
  if (text.includes('pantalon') || text.includes('palazzo') || text.includes('jean') || text.includes('wide-leg')) {
    return 'wide-pants';
  }

  // Conjuntos y Outerwear
  if (text.includes('conjunto')) return 'set-shirt';
  if (text.includes('hoodie') || text.includes('sudadera') || text.includes('capucha')) return 'hoodie';
  if (text.includes('bomber') || text.includes('ma-1')) return 'bomber';
  if (text.includes('cortaviento') || text.includes('termica')) return 'windbreaker';
  if (text.includes('abrigo') || text.includes('cashmere')) return 'coat';
  if (text.includes('kimono')) return 'kimono';
  if (text.includes('chaleco')) return 'vest';

  // Tops / Poleras / Camisetas / Blusas
  if (text.includes('deportivo') || text.includes('bra') || text.includes('sujetador')) return 'sports-bra';
  if (text.includes('dry-fit') || text.includes('performance')) return 'dryfit-tee';
  if (text.includes('oversize') || text.includes('boxy') || text.includes('polera')) return 'oversize-tee';
  if (text.includes('sweetra') || text.includes('corazon')) return 'sweetheart';
  if (text.includes('punto') || text.includes('rayado') || text.includes('acanalado')) return 'knit';
  return 'blouse';
}

function getSizeModifiers(tallaCode?: string): { widthScale: number; lengthScale: number; boxy: boolean } {
  const t = (tallaCode || 'M').toUpperCase();
  const boxy = t.includes('BOXY') || t.includes('OVERSIZE');
  let widthScale = 1.0;
  let lengthScale = 1.0;

  if (/\bXS\b/.test(t)) {
    widthScale = 0.91;
    lengthScale = 0.95;
  } else if (/\bS\b/.test(t)) {
    widthScale = 0.96;
    lengthScale = 0.97;
  } else if (/\bL\b/.test(t)) {
    widthScale = 1.07;
    lengthScale = 1.04;
  } else if (/\bXL\b/.test(t)) {
    widthScale = 1.13;
    lengthScale = 1.08;
  }

  if (boxy) {
    widthScale += 0.08;
    lengthScale += 0.03;
  }
  return { widthScale, lengthScale, boxy };
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const expanded =
    clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const value = Number.parseInt(expanded, 16);
  if (Number.isNaN(value)) return [214, 198, 165];
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function colorWithAlpha(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function adjustBrightness(hex: string, amount: number): string {
  const [r, g, b] = parseHex(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  return `rgb(${clamp(r + amount)}, ${clamp(g + amount)}, ${clamp(b + amount)})`;
}

function pt(x: number, y: number): Point {
  return { x, y };
}

function mix(a: Point, b: Point, t: number): Point {
  return pt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
}

function normal(a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.max(0.001, Math.hypot(dx, dy));
  return pt(-dy / len, dx / len);
}

function offset(p: Point, dir: Point, dist: number): Point {
  return pt(p.x + dir.x * dist, p.y + dir.y * dist);
}

function toMirroredPoint(lm: { x: number; y: number }, w: number, h: number): Point {
  return pt((1 - lm.x) * w, lm.y * h);
}

function createFabricGradient(
  ctx: CanvasRenderingContext2D,
  left: number,
  right: number,
  color: string,
  yaw = 0,
): CanvasGradient {
  const grad = ctx.createLinearGradient(left, 0, right, 0);
  const leftShade = yaw > 0 ? -48 : -32;
  const rightShade = yaw < 0 ? -48 : -32;
  grad.addColorStop(0, adjustBrightness(color, leftShade));
  grad.addColorStop(0.18, adjustBrightness(color, -10));
  grad.addColorStop(0.45, adjustBrightness(color, 18));
  grad.addColorStop(0.68, adjustBrightness(color, 24));
  grad.addColorStop(0.88, adjustBrightness(color, -8));
  grad.addColorStop(1, adjustBrightness(color, rightShade));
  return grad;
}

function fillStyledFabric(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  left: number,
  right: number,
  top: number,
  bottom: number,
  color: string,
  colorName: string,
  kind: GarmentKind,
  yaw: number,
) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = createFabricGradient(ctx, left, right, color, yaw);
  ctx.fill(path);
  ctx.restore();

  ctx.save();
  ctx.clip(path);

  if (colorName.toLowerCase().includes('raya') || kind === 'knit') {
    const stripeGap = Math.max(10, (bottom - top) / 14);
    ctx.strokeStyle = colorWithAlpha('#F6F3EB', 0.42);
    ctx.lineWidth = Math.max(2.5, stripeGap * 0.28);
    for (let y = top; y < bottom; y += stripeGap) {
      ctx.beginPath();
      ctx.moveTo(left - 10, y);
      ctx.lineTo(right + 10, y);
      ctx.stroke();
    }
  }

  if (colorName.toLowerCase().includes('acid') || colorName.toLowerCase().includes('washed')) {
    const wash = ctx.createRadialGradient(
      (left + right) / 2,
      (top + bottom) * 0.42,
      10,
      (left + right) / 2,
      (top + bottom) * 0.42,
      Math.max(80, right - left),
    );
    wash.addColorStop(0, 'rgba(255,255,255,0.12)');
    wash.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = wash;
    ctx.fillRect(left - 20, top - 20, right - left + 40, bottom - top + 40);
  }

  if (kind === 'slip-dress' || kind === 'skirt' || kind === 'blouse') {
    const sheen = ctx.createLinearGradient(left, top, right, bottom);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0.14)');
    sheen.addColorStop(0.55, 'rgba(255,255,255,0.03)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = sheen;
    ctx.fillRect(left - 10, top - 10, right - left + 20, bottom - top + 20);
  }

  const midX = (left + right) / 2;
  ctx.strokeStyle = adjustBrightness(color, -26);
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 1.6;
  for (const r of [-0.25, 0.25]) {
    ctx.beginPath();
    ctx.moveTo(midX + (right - left) * r, top + (bottom - top) * 0.25);
    ctx.quadraticCurveTo(
      midX + (right - left) * r * 1.1,
      (top + bottom) * 0.65,
      midX + (right - left) * r * 0.9,
      bottom - 4,
    );
    ctx.stroke();
  }

  ctx.restore();

  ctx.save();
  ctx.strokeStyle = adjustBrightness(color, -45);
  ctx.lineWidth = 1.5;
  ctx.stroke(path);
  ctx.restore();
}

function drawSleeveSegment(
  ctx: CanvasRenderingContext2D,
  shoulder: Point,
  elbow: Point,
  wrist: Point | undefined,
  upperW: number,
  midW: number,
  wristW: number,
  color: string,
  shortOnly: boolean,
  flared: boolean,
  ribbedCuff: boolean,
) {
  const end = shortOnly ? mix(shoulder, elbow, 0.56) : wrist || elbow;
  const dir1 = normal(shoulder, elbow);
  const dir2 = normal(elbow, end);

  const sTop = offset(shoulder, dir1, -upperW);
  const sBot = offset(shoulder, dir1, upperW);
  const eTop = offset(shortOnly ? end : elbow, dir1, -midW);
  const eBot = offset(shortOnly ? end : elbow, dir1, midW);
  const wTop = offset(end, dir2, -(flared ? wristW * 1.55 : wristW));
  const wBot = offset(end, dir2, flared ? wristW * 1.55 : wristW);

  const path = new Path2D();
  path.moveTo(sTop.x, sTop.y);
  if (shortOnly) {
    path.lineTo(eTop.x, eTop.y);
    path.lineTo(eBot.x, eBot.y);
  } else {
    path.quadraticCurveTo(eTop.x, eTop.y, wTop.x, wTop.y);
    path.lineTo(wBot.x, wBot.y);
    path.quadraticCurveTo(eBot.x, eBot.y, sBot.x, sBot.y);
  }
  path.closePath();

  ctx.save();
  ctx.fillStyle = createFabricGradient(
    ctx,
    Math.min(sTop.x, wTop.x, sBot.x, wBot.x),
    Math.max(sTop.x, wTop.x, sBot.x, wBot.x),
    color,
  );
  ctx.fill(path);
  ctx.strokeStyle = adjustBrightness(color, -45);
  ctx.lineWidth = 1.4;
  ctx.stroke(path);

  if (ribbedCuff && !shortOnly) {
    ctx.strokeStyle = adjustBrightness(color, -30);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(wTop.x, wTop.y);
    ctx.lineTo(wBot.x, wBot.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBottomGarment(
  ctx: CanvasRenderingContext2D,
  kind: 'cargo' | 'wide-pants' | 'skirt' | 'leggings' | 'shorts',
  pose: PoseResult,
  w: number,
  h: number,
  color: string,
  colorName: string,
  sizeMod: { widthScale: number; lengthScale: number },
  yaw: number,
) {
  const sLh = toMirroredPoint(pose.leftHip, w, h);
  const sRh = toMirroredPoint(pose.rightHip, w, h);
  const hipLeft = sRh.x <= sLh.x ? sRh : sLh;
  const hipRight = sRh.x <= sLh.x ? sLh : sRh;

  const hipSpan = Math.max(55, Math.hypot(hipRight.x - hipLeft.x, hipRight.y - hipLeft.y));
  const hipMid = mix(hipLeft, hipRight, 0.5);

  const lKneeLm = pose.allLandmarks?.[LANDMARK.LEFT_KNEE];
  const rKneeLm = pose.allLandmarks?.[LANDMARK.RIGHT_KNEE];
  const lAnkleLm = pose.allLandmarks?.[LANDMARK.LEFT_ANKLE];
  const rAnkleLm = pose.allLandmarks?.[LANDMARK.RIGHT_ANKLE];

  const defaultLegLen = hipSpan * (kind === 'shorts' ? 0.95 : kind === 'skirt' ? 1.55 : 2.55) * sizeMod.lengthScale;
  const lKnee = lKneeLm && (lKneeLm.visibility ?? 0) > 0.25 ? toMirroredPoint(lKneeLm, w, h) : pt(hipLeft.x - 4, hipLeft.y + defaultLegLen * 0.52);
  const rKnee = rKneeLm && (rKneeLm.visibility ?? 0) > 0.25 ? toMirroredPoint(rKneeLm, w, h) : pt(hipRight.x + 4, hipRight.y + defaultLegLen * 0.52);

  const legLeftEnd =
    kind === 'shorts'
      ? mix(hipLeft, lKnee, 0.62)
      : lAnkleLm && (lAnkleLm.visibility ?? 0) > 0.25
        ? toMirroredPoint(lAnkleLm, w, h)
        : pt(lKnee.x - 4, hipLeft.y + defaultLegLen);
  const legRightEnd =
    kind === 'shorts'
      ? mix(hipRight, rKnee, 0.62)
      : rAnkleLm && (rAnkleLm.visibility ?? 0) > 0.25
        ? toMirroredPoint(rAnkleLm, w, h)
        : pt(rKnee.x + 4, hipRight.y + defaultLegLen);

  const waistPad = hipSpan * 0.16 * sizeMod.widthScale;
  const wl = pt(hipLeft.x - waistPad, hipLeft.y - hipSpan * 0.12);
  const wr = pt(hipRight.x + waistPad, hipRight.y - hipSpan * 0.12);

  if (kind === 'skirt') {
    const hemY = Math.max(legLeftEnd.y, legRightEnd.y) * 0.85 + hipMid.y * 0.15;
    const flare = hipSpan * 0.42 * sizeMod.widthScale;
    const path = new Path2D();
    path.moveTo(wl.x, wl.y);
    path.lineTo(wr.x, wr.y);
    path.quadraticCurveTo(wr.x + flare * 0.7, (wl.y + hemY) / 2, wr.x + flare, hemY);
    path.quadraticCurveTo(hipMid.x, hemY + 14, wl.x - flare, hemY);
    path.quadraticCurveTo(wl.x - flare * 0.7, (wl.y + hemY) / 2, wl.x, wl.y);
    path.closePath();
    fillStyledFabric(ctx, path, wl.x - flare, wr.x + flare, wl.y, hemY, color, colorName, kind, yaw);
    return;
  }

  const legWidthFactor = kind === 'leggings' ? 0.22 : kind === 'shorts' ? 0.34 : kind === 'cargo' ? 0.42 : 0.44;
  const legHalfW = hipSpan * legWidthFactor * sizeMod.widthScale;
  const crotch = pt(hipMid.x, hipMid.y + hipSpan * 0.38);

  const path = new Path2D();
  path.moveTo(wl.x, wl.y);
  path.lineTo(wr.x, wr.y);
  path.lineTo(legRightEnd.x + legHalfW * 0.75, legRightEnd.y);
  path.lineTo(legRightEnd.x - legHalfW * 0.55, legRightEnd.y);
  path.lineTo(crotch.x + 4, crotch.y);
  path.lineTo(crotch.x - 4, crotch.y);
  path.lineTo(legLeftEnd.x + legHalfW * 0.55, legLeftEnd.y);
  path.lineTo(legLeftEnd.x - legHalfW * 0.75, legLeftEnd.y);
  path.closePath();

  const minX = Math.min(wl.x, legLeftEnd.x - legHalfW);
  const maxX = Math.max(wr.x, legRightEnd.x + legHalfW);
  const maxY = Math.max(legLeftEnd.y, legRightEnd.y);
  fillStyledFabric(ctx, path, minX, maxX, wl.y, maxY, color, colorName, kind, yaw);

  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = adjustBrightness(color, -24);
  ctx.fillRect(minX, wl.y, maxX - minX, Math.max(8, hipSpan * 0.1));

  if (kind === 'cargo') {
    const pocketW = Math.max(12, hipSpan * 0.22);
    const pocketH = Math.max(16, hipSpan * 0.28);
    ctx.fillStyle = adjustBrightness(color, -16);
    ctx.strokeStyle = adjustBrightness(color, -42);
    ctx.lineWidth = 1.3;
    const py = mix(hipLeft, lKnee, 0.55).y;
    ctx.fillRect(wl.x + 2, py, pocketW, pocketH);
    ctx.strokeRect(wl.x + 2, py, pocketW, pocketH);
    ctx.fillRect(wr.x - pocketW - 2, py, pocketW, pocketH);
    ctx.strokeRect(wr.x - pocketW - 2, py, pocketW, pocketH);
  }
  ctx.restore();
}

/**
 * Dibuja cualquier prenda de ropa en Canvas 2D anclada a los landmarks de MediaPipe.
 */
export function drawGarment2D(ctx: CanvasRenderingContext2D, options: DrawGarmentOptions): void {
  const { pose, style, color, colorName = '', tallaCode, productName, category, modelUrl, width, height } = options;
  const kind = resolveGarmentKind(modelUrl, productName, category);
  const sizeMod = getSizeModifiers(tallaCode);

  const yaw = Math.max(-0.8, Math.min(0.8, (pose.leftShoulder.z - pose.rightShoulder.z) * 2.2));

  if (kind === 'cargo' || kind === 'wide-pants' || kind === 'skirt' || kind === 'leggings' || kind === 'shorts') {
    drawBottomGarment(ctx, kind, pose, width, height, color, colorName, sizeMod, yaw);
    return;
  }

  const sRs = toMirroredPoint(pose.rightShoulder, width, height);
  const sLs = toMirroredPoint(pose.leftShoulder, width, height);
  const sRh = toMirroredPoint(pose.rightHip, width, height);
  const sLh = toMirroredPoint(pose.leftHip, width, height);

  const shoulderLeft = sRs.x <= sLs.x ? sRs : sLs;
  const shoulderRight = sRs.x <= sLs.x ? sLs : sRs;
  const hipLeft = sRh.x <= sLh.x ? sRh : sLh;
  const hipRight = sRh.x <= sLh.x ? sLh : sRh;

  const shoulderSpan = Math.max(48, Math.hypot(shoulderRight.x - shoulderLeft.x, shoulderRight.y - shoulderLeft.y));
  const torsoHeight = Math.max(
    shoulderSpan * 1.12,
    (hipLeft.y + hipRight.y) / 2 - (shoulderLeft.y + shoulderRight.y) / 2,
  );

  const isDress = kind === 'slip-dress' || kind === 'night-dress' || kind === 'shirt-dress' || kind === 'hoodie-dress';
  const isLongOuter = kind === 'coat' || kind === 'kimono';
  const isCropped = (productName || '').toLowerCase().includes('cropped') || kind === 'sports-bra';

  const extraLength = isDress
    ? torsoHeight * (kind === 'hoodie-dress' ? 0.42 : 0.72)
    : isLongOuter
      ? torsoHeight * 0.48
      : isCropped
        ? -torsoHeight * (kind === 'sports-bra' ? 0.52 : 0.24)
        : torsoHeight * 0.08;

  const padShoulder = shoulderSpan * (kind === 'oversize-tee' || kind === 'hoodie' || kind === 'bomber' ? 0.22 : 0.14) * sizeMod.widthScale;
  const tl = pt(shoulderLeft.x - padShoulder, shoulderLeft.y - shoulderSpan * 0.06);
  const tr = pt(shoulderRight.x + padShoulder, shoulderRight.y - shoulderSpan * 0.06);

  const hipWidthPad = shoulderSpan * (isDress ? 0.34 : kind === 'oversize-tee' || kind === 'hoodie' ? 0.22 : 0.12) * sizeMod.widthScale;
  const bl = pt(hipLeft.x - hipWidthPad, hipLeft.y + extraLength * sizeMod.lengthScale);
  const br = pt(hipRight.x + hipWidthPad, hipRight.y + extraLength * sizeMod.lengthScale);

  const neckCenter = mix(tl, tr, 0.5);
  const neckW = shoulderSpan * (kind === 'slip-dress' || kind === 'sweetheart' ? 0.28 : 0.2);
  const neckDrop = shoulderSpan * (kind === 'sweetheart' ? 0.22 : kind === 'vest' || kind === 'kimono' ? 0.28 : 0.13);

  const hasSleeves =
    style !== 'sin-mangas' &&
    kind !== 'slip-dress' &&
    kind !== 'night-dress' &&
    kind !== 'vest' &&
    kind !== 'sports-bra';

  if (hasSleeves && pose.leftElbow && pose.rightElbow) {
    const shortSleeve =
      style === 'manga-corta' || kind === 'oversize-tee' || kind === 'dryfit-tee' || kind === 'sweetheart';
    const flared = kind === 'sweetheart' || kind === 'kimono';
    const ribbedCuff = kind === 'hoodie' || kind === 'bomber';
    const sleeveBase = shoulderSpan * (kind === 'oversize-tee' || kind === 'hoodie' || kind === 'bomber' ? 0.19 : 0.14) * sizeMod.widthScale;

    const rElbow = toMirroredPoint(pose.rightElbow, width, height);
    const lElbow = toMirroredPoint(pose.leftElbow, width, height);
    const rWrist = pose.rightWrist ? toMirroredPoint(pose.rightWrist, width, height) : undefined;
    const lWrist = pose.leftWrist ? toMirroredPoint(pose.leftWrist, width, height) : undefined;

    drawSleeveSegment(ctx, shoulderLeft, rElbow, rWrist, sleeveBase, sleeveBase * 0.85, sleeveBase * 0.65, color, shortSleeve, flared, ribbedCuff);
    drawSleeveSegment(ctx, shoulderRight, lElbow, lWrist, sleeveBase, sleeveBase * 0.85, sleeveBase * 0.65, color, shortSleeve, flared, ribbedCuff);
  }

  if (kind === 'hoodie' || kind === 'hoodie-dress') {
    const hoodPath = new Path2D();
    hoodPath.moveTo(neckCenter.x - neckW * 1.15, tl.y + 4);
    hoodPath.quadraticCurveTo(neckCenter.x, tl.y - shoulderSpan * 0.28, neckCenter.x + neckW * 1.15, tr.y + 4);
    hoodPath.closePath();
    ctx.save();
    ctx.fillStyle = adjustBrightness(color, -22);
    ctx.fill(hoodPath);
    ctx.strokeStyle = adjustBrightness(color, -45);
    ctx.stroke(hoodPath);
    ctx.restore();
  }

  const bodyPath = new Path2D();
  bodyPath.moveTo(tl.x, tl.y);
  bodyPath.lineTo(neckCenter.x - neckW, tl.y);

  if (kind === 'sweetheart') {
    bodyPath.quadraticCurveTo(neckCenter.x - neckW * 0.45, neckCenter.y + neckDrop * 0.6, neckCenter.x, neckCenter.y + neckDrop * 0.9);
    bodyPath.quadraticCurveTo(neckCenter.x + neckW * 0.45, neckCenter.y + neckDrop * 0.6, neckCenter.x + neckW, tr.y);
  } else {
    bodyPath.quadraticCurveTo(neckCenter.x, neckCenter.y + neckDrop, neckCenter.x + neckW, tr.y);
  }

  bodyPath.lineTo(tr.x, tr.y);
  bodyPath.quadraticCurveTo(mix(tr, br, 0.45).x - shoulderSpan * 0.04, mix(tr, br, 0.45).y, br.x, br.y);
  bodyPath.quadraticCurveTo(mix(bl, br, 0.5).x, Math.max(bl.y, br.y) + 8, bl.x, bl.y);
  bodyPath.quadraticCurveTo(mix(tl, bl, 0.45).x + shoulderSpan * 0.04, mix(tl, bl, 0.45).y, tl.x, tl.y);
  bodyPath.closePath();

  const minX = Math.min(tl.x, bl.x);
  const maxX = Math.max(tr.x, br.x);
  const minY = Math.min(tl.y, tr.y);
  const maxY = Math.max(bl.y, br.y);

  fillStyledFabric(ctx, bodyPath, minX, maxX, minY, maxY, color, colorName, kind, yaw);

  ctx.save();
  ctx.clip(bodyPath);

  if (kind === 'blouse' || kind === 'shirt-dress' || kind === 'coat' || kind === 'vest') {
    ctx.strokeStyle = adjustBrightness(color, -32);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(neckCenter.x, neckCenter.y + neckDrop * 0.7);
    ctx.lineTo(neckCenter.x, maxY - 12);
    ctx.stroke();

    ctx.fillStyle = '#F6F3EB';
    const numBtns = kind === 'vest' ? 4 : 6;
    for (let i = 0; i < numBtns; i++) {
      const by = neckCenter.y + neckDrop + i * ((maxY - neckCenter.y - neckDrop - 18) / numBtns);
      ctx.beginPath();
      ctx.arc(neckCenter.x, by, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (kind === 'bomber' || kind === 'windbreaker') {
    ctx.strokeStyle = '#9CA3AF';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(neckCenter.x, neckCenter.y + neckDrop * 0.7);
    ctx.lineTo(neckCenter.x, maxY);
    ctx.stroke();
  }

  if (kind === 'hoodie' || kind === 'hoodie-dress') {
    const pw = shoulderSpan * 0.56;
    const ph = torsoHeight * 0.24;
    const py = maxY - ph - 14;
    ctx.fillStyle = adjustBrightness(color, -14);
    ctx.strokeStyle = adjustBrightness(color, -36);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(neckCenter.x - pw / 2, py, pw, ph, 10);
    ctx.fill();
    ctx.stroke();
  }

  if (kind === 'sports-bra') {
    ctx.fillStyle = adjustBrightness(color, -28);
    ctx.fillRect(minX, maxY - 14, maxX - minX, 16);
  }

  if (kind === 'kimono') {
    const waistY = mix(neckCenter, pt(neckCenter.x, maxY), 0.45).y;
    ctx.fillStyle = adjustBrightness(color, -30);
    ctx.fillRect(minX, waistY, maxX - minX, 12);
  }

  ctx.restore();

  if (kind === 'set-shirt') {
    drawBottomGarment(ctx, 'wide-pants', pose, width, height, color, colorName, sizeMod, yaw);
  }
}
