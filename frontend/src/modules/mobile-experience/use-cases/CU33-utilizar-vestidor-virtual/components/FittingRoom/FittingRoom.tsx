/**
 * @caso-de-uso CU25 — Utilizar vestidor virtual
 * @subsistema Experiencia Móvil
 * @capa Boundary — Frontend web
 * @responsabilidad Implementa una parte reutilizable de la interfaz de Frontend web y comunica eventos al controlador de presentación.
 * @secuencia Cliente -> vestidor virtual -> controlador de experiencia -> servicios de cámara y renderizado -> Producto/Variante/Recursos 3D.
 */
import React, { useRef, useState } from 'react';
import { WebcamCanvas } from '../WebcamCanvas/WebcamCanvas';
import { GarmentOverlay } from '../GarmentOverlay/GarmentOverlay';
import { PhotoTryOnPanel } from '../PhotoTryOnPanel/PhotoTryOnPanel';
import type {
  GarmentTransform,
  Garment3DTransform,
  ArVariant,
  WebcamStatus,
  PoseResult,
} from '../../types/virtual-fitting.types';
import { CameraOff, ShieldAlert, Sparkles, Camera, Image as ImageIcon } from 'lucide-react';
import './FittingRoom.css';

interface FittingRoomProps {
  webcamStatus: WebcamStatus;
  webcamError: string | null;
  setVideoElement: (el: HTMLVideoElement | null) => void;
  setDebugCanvas: (el: HTMLCanvasElement | null) => void;
  startDetection: (video: HTMLVideoElement) => void;
  setGarmentDimensions: (width: number, height: number) => void;
  garmentTransform: GarmentTransform | null;
  garmentTransform3D?: Garment3DTransform | null;
  poseResult?: PoseResult | null;
  currentVariant: ArVariant | null;
  productId?: number;
  productName?: string;
  category?: string;
  trackingLost: boolean;
  showDebugLandmarks: boolean;
  onRequestPermissionAgain?: () => void;
}

/**
 * Escenario principal de Realidad Aumentada.
 * Superpone el stream de la webcam con la prenda virtual calculada en tiempo real.
 * Soporta visualización tridimensional 3D (Three.js) y modo 2D foto.
 */
export const FittingRoom: React.FC<FittingRoomProps> = ({
  webcamStatus,
  webcamError,
  setVideoElement,
  setDebugCanvas,
  startDetection,
  setGarmentDimensions,
  garmentTransform,
  poseResult,
  currentVariant,
  productId,
  productName,
  category,
  trackingLost,
  showDebugLandmarks,
  onRequestPermissionAgain,
}) => {
  const [renderMode, setRenderMode] = useState<'ar-live' | 'photo-ai'>('ar-live');
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const [videoDims, setVideoDims] = useState<{ width: number; height: number }>({
    width: 640,
    height: 480,
  });

  const handleSetVideoElement = React.useCallback(
    (el: HTMLVideoElement | null) => {
      localVideoRef.current = el;
      setVideoElement(el);
    },
    [setVideoElement],
  );

  const handleCaptureForAi = () => {
    const video = localVideoRef.current;
    if (!video || video.readyState < 2) {
      setRenderMode('photo-ai');
      return;
    }
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, w, h);
      setCapturedPhoto(canvas.toDataURL('image/jpeg', 0.9));
    }
    setRenderMode('photo-ai');
  };

  const handleDimensionsChange = React.useCallback((w: number, h: number) => {
    if (w > 0 && h > 0) {
      setVideoDims((prev) => {
        if (prev.width === w && prev.height === h) return prev;
        return { width: w, height: h };
      });
      setGarmentDimensions(w, h);
    }
  }, [setGarmentDimensions]);

  return (
    <div className="fitting-room-viewport">
      {/* Caso: Permiso de webcam denegado (RN-M6-01) */}
      {webcamStatus === 'denied' && (
        <div className="fitting-permission-denied-card">
          <CameraOff size={48} className="text-rose-500" />
          <h3>Acceso a la cámara denegado</h3>
          <p>
            Para poder utilizar el Vestidor Virtual y superponer la prenda sobre tu cuerpo,
            es necesario autorizar el acceso a la cámara en tu navegador.
          </p>
          {onRequestPermissionAgain && (
            <button
              type="button"
              className="btn-retry-permission"
              onClick={onRequestPermissionAgain}
            >
              Reintentar permiso
            </button>
          )}
        </div>
      )}

      {/* Caso: Error general de cámara */}
      {webcamStatus === 'error' && (
        <div className="fitting-permission-denied-card">
          <ShieldAlert size={48} className="text-amber-500" />
          <h3>Error al conectar con la cámara</h3>
          <p>{webcamError || 'No se pudo iniciar la transmisión de video.'}</p>
        </div>
      )}

      {/* Stream de video activo y prenda en RA */}
      <div className="fitting-viewport-media" style={{ display: renderMode === 'ar-live' ? 'block' : 'none' }}>
        <WebcamCanvas
          setVideoElement={handleSetVideoElement}
          setDebugCanvas={setDebugCanvas}
          onVideoReady={startDetection}
          onDimensionsChange={handleDimensionsChange}
          showDebugLandmarks={showDebugLandmarks}
        />

        {/* AR en Vivo Canvas 2D anatómico por prenda, color y talla */}
        <GarmentOverlay
          transform={garmentTransform}
          variant={currentVariant}
          productName={productName}
          category={category}
          poseResult={poseResult}
          trackingLost={trackingLost}
          videoWidth={videoDims.width}
          videoHeight={videoDims.height}
        />

        {/* Selector de Modo AR en Vivo vs Foto con IA */}
        <div className="fitting-mode-toggle-bar">
          <button
            type="button"
            className="btn-mode-toggle active"
            onClick={() => setRenderMode('ar-live')}
            title="Realidad Aumentada en vivo con malla elástica sobre el cuerpo"
          >
            <Camera size={14} />
            <span>AR en Vivo</span>
          </button>
          <button
            type="button"
            className="btn-mode-toggle"
            onClick={() => setRenderMode('photo-ai')}
            title="Sube una foto o toma una captura para probarte la prenda con IA"
          >
            <ImageIcon size={14} />
            <span>Probar en Foto (IA)</span>
          </button>
          <button
            type="button"
            className="btn-mode-toggle"
            onClick={handleCaptureForAi}
            title="Capturar toma actual de la cámara y probar con IA"
            style={{ backgroundColor: 'rgba(196, 149, 106, 0.9)', color: '#fff', borderColor: '#C4956A' }}
          >
            <Sparkles size={14} />
            <span>Capturar y probar con IA</span>
          </button>
        </div>

        {/* Marca de agua / Badge RA */}
        <div className="fitting-ar-active-badge">
          <Sparkles size={13} />
          <span>REALIDAD AUMENTADA EN VIVO</span>
        </div>

        {/* Disclaimer inferior (RN-M6-12) */}
        <div className="fitting-ar-disclaimer-overlay">
          <span>Representación visual interactiva en tiempo real</span>
        </div>
      </div>

      {renderMode === 'photo-ai' && (
        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', padding: '0.5rem', background: '#141416' }}>
            <button
              type="button"
              className="btn-mode-toggle"
              onClick={() => setRenderMode('ar-live')}
            >
              <Camera size={14} />
              <span>AR en Vivo</span>
            </button>
            <button
              type="button"
              className="btn-mode-toggle active"
              onClick={() => setRenderMode('photo-ai')}
            >
              <ImageIcon size={14} />
              <span>Probar en Foto (IA)</span>
            </button>
          </div>
          <PhotoTryOnPanel
            productId={productId}
            productName={productName}
            category={category}
            variant={currentVariant}
            initialPersonImage={capturedPhoto}
            onBackToLive={() => setRenderMode('ar-live')}
          />
        </div>
      )}
    </div>
  );
};
