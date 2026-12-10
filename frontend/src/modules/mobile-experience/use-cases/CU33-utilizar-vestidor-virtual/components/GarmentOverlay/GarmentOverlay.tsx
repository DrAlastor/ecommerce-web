/**
 * @caso-de-uso CU25 — Utilizar vestidor virtual
 * @subsistema Experiencia Móvil
 * @capa Boundary — Frontend web
 * @responsabilidad Implementa una parte reutilizable de la interfaz de Frontend web y comunica eventos al controlador de presentación.
 * @secuencia Cliente -> vestidor virtual -> controlador de experiencia -> servicios de cámara y renderizado -> Producto/Variante/Recursos 3D.
 */
import React, { useEffect, useRef, useState } from 'react';
import type { GarmentTransform, ArVariant, PoseResult } from '../../types/virtual-fitting.types';
import {
  drawGarment2D,
  resolveGarmentKind,
  type DynamicGarmentStyle,
} from '../../utils/garment-2d-renderer';
import {
  drawElasticGarmentMesh,
  loadPreparedGarmentTexture,
  type PreparedGarmentTexture,
} from '../../utils/elastic-garment-mesh';
import api from '../../../../../../services/api/api';
import { AlertCircle, Shirt, Scissors, Eye, Sparkles } from 'lucide-react';
import './GarmentOverlay.css';

interface GarmentOverlayProps {
  transform: GarmentTransform | null;
  variant: ArVariant | null;
  productName?: string;
  category?: string;
  poseResult?: PoseResult | null;
  trackingLost: boolean;
  videoWidth?: number;
  videoHeight?: number;
}

type StyleMode = 'malla' | DynamicGarmentStyle | 'foto';

function resolveColor(variant: ArVariant | null): string {
  if (!variant) return '#D6C6A5';
  const hex = variant.color.codigo_hex?.trim();
  if (hex && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex)) {
    return hex;
  }
  const name = variant.color.nombre.toLowerCase();
  if (name.includes('marfil') || name.includes('blanco') || name.includes('crema') || name.includes('crudo')) return '#F4F4F2';
  if (name.includes('mocha') || name.includes('moca') || name.includes('marron') || name.includes('marrón')) return '#6E4F42';
  if (name.includes('beige') || name.includes('sand') || name.includes('arena')) return '#C4B49E';
  if (name.includes('verde') || name.includes('oliva')) return '#4D5645';
  if (name.includes('cyan') || name.includes('azul')) return '#00F2FE';
  if (name.includes('gris')) return '#94A3B8';
  if (name.includes('rojo')) return '#C62828';
  if (name.includes('negro') || name.includes('grafito')) return '#18181B';
  return '#D6C6A5';
}

export const GarmentOverlay: React.FC<GarmentOverlayProps> = ({
  transform,
  variant,
  productName,
  category,
  poseResult,
  trackingLost,
  videoWidth = 640,
  videoHeight = 480,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedStyle, setSelectedStyle] = useState<StyleMode>('manga-larga');
  const [meshTexture, setMeshTexture] = useState<PreparedGarmentTexture | null>(null);
  const baseColor = resolveColor(variant);
  const garmentKind = resolveGarmentKind(variant?.modelo_3d_url, productName, category);
  const isDress =
    garmentKind === 'night-dress' ||
    garmentKind === 'slip-dress' ||
    garmentKind === 'shirt-dress' ||
    garmentKind === 'hoodie-dress';
  const styleMode: StyleMode = isDress && selectedStyle !== 'foto' && selectedStyle !== 'malla' && garmentKind !== 'shirt-dress' && garmentKind !== 'hoodie-dress'
    ? 'sin-mangas'
    : selectedStyle;

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (!variant?.imagen_url) {
      setMeshTexture(null);
      return;
    }

    const loadViaProxy = async () => {
      try {
        if (/^https?:\/\//i.test(variant.imagen_url!)) {
          const resp = await api.get('/virtual-fitting/garment-image', {
            params: { url: variant.imagen_url },
            responseType: 'blob',
            timeout: 20000,
          });
          objectUrl = URL.createObjectURL(resp.data);
          const tex = await loadPreparedGarmentTexture(objectUrl);
          if (active) setMeshTexture(tex);
        } else {
          const tex = await loadPreparedGarmentTexture(variant.imagen_url!);
          if (active) setMeshTexture(tex);
        }
      } catch {
        // Fallback directo sin proxy si la URL ya permite CORS
        const tex = await loadPreparedGarmentTexture(variant.imagen_url!);
        if (active) setMeshTexture(tex);
      }
    };

    loadViaProxy();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [variant?.imagen_url]);

  useEffect(() => {
    if (styleMode === 'foto') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, videoWidth, videoHeight);
    if (!poseResult?.isDetected || trackingLost) return;

    if (styleMode === 'malla') {
      if (meshTexture) {
        drawElasticGarmentMesh(ctx, meshTexture, poseResult, videoWidth, videoHeight);
      }
      return;
    }

    drawGarment2D(ctx, {
      pose: poseResult,
      style: styleMode,
      color: baseColor,
      colorName: variant?.color?.nombre,
      tallaCode: variant?.talla?.codigo,
      productName,
      category,
      modelUrl: variant?.modelo_3d_url,
      width: videoWidth,
      height: videoHeight,
    });
  }, [
    poseResult,
    trackingLost,
    styleMode,
    meshTexture,
    baseColor,
    variant?.color?.nombre,
    variant?.talla?.codigo,
    variant?.modelo_3d_url,
    productName,
    category,
    videoWidth,
    videoHeight,
  ]);

  return (
    <div className="garment-overlay-container">
      {trackingLost && (
        <div className="tracking-lost-alert">
          <AlertCircle size={20} />
          <span>Posición corporal perdida. Procura mantener visible tu torso.</span>
        </div>
      )}

      {styleMode !== 'foto' && (
        <canvas
          ref={canvasRef}
          className="garment-dynamic-canvas"
          width={videoWidth}
          height={videoHeight}
        />
      )}

      {styleMode === 'foto' && !trackingLost && (
        <div
          className="garment-entity-wrapper"
          style={
            transform
              ? {
                  left: `${(transform.x / videoWidth) * 100}%`,
                  top: `${(transform.y / videoHeight) * 100}%`,
                  width: `${transform.scaleX}px`,
                  height: `${transform.scaleY}px`,
                  transform: `translate(-50%, -50%) rotate(${transform.rotation}rad)`,
                }
              : {
                  left: '50%',
                  top: '45%',
                  width: '320px',
                  height: '380px',
                  transform: 'translate(-50%, -50%)',
                }
          }
        >
          {variant?.imagen_url ? (
            <img
              src={variant.imagen_url}
              alt={variant.sku}
              className="garment-image-fitted"
              onError={(event) => {
                event.currentTarget.src = '/assets/fitting/tshirt-default.png';
              }}
            />
          ) : (
            <div className="garment-size-badge">
              <span>Cargando prenda…</span>
            </div>
          )}
        </div>
      )}

      <div className="garment-style-selector-bar">
        <button
          type="button"
          className={`btn-style-pill ${styleMode === 'malla' ? 'active' : ''}`}
          onClick={() => setSelectedStyle('malla')}
          title="Malla elástica 2.5D con la imagen real de la prenda"
        >
          <Sparkles size={13} />
          <span>Malla AR</span>
        </button>
        {isDress ? (
          <button
            type="button"
            className={`btn-style-pill ${styleMode === 'sin-mangas' ? 'active' : ''}`}
            onClick={() => setSelectedStyle('sin-mangas')}
          >
            <Sparkles size={13} />
            <span>Silueta del vestido</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              className={`btn-style-pill ${styleMode === 'manga-larga' ? 'active' : ''}`}
              onClick={() => setSelectedStyle('manga-larga')}
              title="Manga larga anatómica que sigue los brazos"
            >
              <Shirt size={13} />
              <span>Manga larga</span>
            </button>
            <button
              type="button"
              className={`btn-style-pill ${styleMode === 'manga-corta' ? 'active' : ''}`}
              onClick={() => setSelectedStyle('manga-corta')}
              title="Manga corta adaptada al brazo"
            >
              <Scissors size={13} />
              <span>Manga corta</span>
            </button>
            <button
              type="button"
              className={`btn-style-pill ${styleMode === 'sin-mangas' ? 'active' : ''}`}
              onClick={() => setSelectedStyle('sin-mangas')}
              title="Silueta sin mangas"
            >
              <span>Sin mangas</span>
            </button>
          </>
        )}
        <button
          type="button"
          className={`btn-style-pill ${styleMode === 'foto' ? 'active' : ''}`}
          onClick={() => setSelectedStyle('foto')}
          title="Fotografía plana del catálogo"
        >
          <Eye size={13} />
          <span>Foto catálogo</span>
        </button>
      </div>
    </div>
  );
};
