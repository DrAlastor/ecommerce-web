import React, { useRef, useState } from 'react';
import { Upload, Camera, Sparkles, RefreshCw, Download, ArrowLeftRight, AlertCircle } from 'lucide-react';
import { virtualFittingService } from '../../services/virtual-fitting.service';
import type { ArVariant } from '../../types/virtual-fitting.types';
import './PhotoTryOnPanel.css';

interface PhotoTryOnPanelProps {
  productId?: number;
  productName?: string;
  category?: string;
  variant: ArVariant | null;
  initialPersonImage?: string | null;
  onBackToLive?: () => void;
}

/**
 * Panel de prueba virtual fotorrealista mediante foto subida o captura de cámara (fal.ai).
 */
export const PhotoTryOnPanel: React.FC<PhotoTryOnPanelProps> = ({
  productId,
  productName,
  category,
  variant,
  initialPersonImage = null,
  onBackToLive,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [personImage, setPersonImage] = useState<string | null>(initialPersonImage);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modelUsed, setModelUsed] = useState<string | null>(null);

  React.useEffect(() => {
    if (initialPersonImage) {
      setPersonImage(initialPersonImage);
      setResultImage(null);
      setErrorMsg(null);
    }
  }, [initialPersonImage]);

  React.useEffect(() => {
    // Limpiar el resultado anterior cuando el usuario cambia de color o talla
    setResultImage(null);
    setShowOriginal(false);
    setErrorMsg(null);
  }, [variant?.id_producto_variante]);

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecciona un archivo de imagen válido (JPG, PNG o WebP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      // Redimensionar a máximo 1280px para que la subida y el procesamiento en IA sean rápidos
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setPersonImage(canvas.toDataURL('image/jpeg', 0.9));
        setResultImage(null);
        setErrorMsg(null);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateTryOn = async () => {
    if (!personImage) {
      setErrorMsg('Primero sube una foto tuya o toma una captura desde la cámara.');
      return;
    }
    if (!variant?.imagen_url && !productId) {
      setErrorMsg('Esta variante no tiene imagen disponible para probar.');
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);
    setShowOriginal(false);

    try {
      const response = await virtualFittingService.tryOnPhoto({
        personImage,
        garmentImage: variant?.imagen_url || undefined,
        variantId: variant?.id_producto_variante,
        productId,
        category,
      });
      setResultImage(response.resultImageUrl);
      setModelUsed(response.modelUsed);
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'No se pudo generar la prueba virtual. Intenta con otra foto con buena iluminación.';
      setErrorMsg(Array.isArray(msg) ? msg.join(', ') : String(msg));
    } finally {
      setIsProcessing(false);
    }
  };

  const displayedImage = resultImage && !showOriginal ? resultImage : personImage;

  return (
    <div className="photo-tryon-panel">
      <div className="photo-tryon-stage">
        {displayedImage ? (
          <img
            src={displayedImage}
            alt={resultImage ? `Resultado con ${productName || 'prenda'}` : 'Foto del cliente'}
            className="photo-tryon-preview"
          />
        ) : (
          <div className="photo-tryon-empty">
            <Sparkles size={40} className="photo-tryon-empty-icon" />
            <h3>Prueba Virtual con IA sobre tu Foto</h3>
            <p>
              Sube una foto tuya de frente o medio cuerpo (con buena luz) o captura una toma desde la cámara en vivo.
            </p>
          </div>
        )}

        {isProcessing && (
          <div className="photo-tryon-loading-overlay">
            <RefreshCw size={36} className="spin" />
            <span>Colocando la prenda sobre tu foto con IA…</span>
            <small>Esto suele tardar entre 5 y 15 segundos</small>
          </div>
        )}

        {resultImage && !isProcessing && (
          <div className="photo-tryon-result-badge">
            <Sparkles size={13} />
            <span>{showOriginal ? 'Foto original' : `IA Try-On (${modelUsed || 'Gemini'})`}</span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="photo-tryon-error">
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="photo-tryon-controls">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileSelected}
          style={{ display: 'none' }}
        />

        <button
          type="button"
          className="btn-photo-secondary"
          onClick={() => fileInputRef.current?.click()}
          disabled={isProcessing}
        >
          <Upload size={15} />
          <span>{personImage ? 'Cambiar foto' : 'Subir foto'}</span>
        </button>

        {onBackToLive && (
          <button
            type="button"
            className="btn-photo-secondary"
            onClick={onBackToLive}
            disabled={isProcessing}
          >
            <Camera size={15} />
            <span>Tomar con cámara</span>
          </button>
        )}

        {resultImage && (
          <>
            <button
              type="button"
              className="btn-photo-secondary"
              onClick={() => setShowOriginal((prev) => !prev)}
              disabled={isProcessing}
            >
              <ArrowLeftRight size={15} />
              <span>{showOriginal ? 'Ver resultado IA' : 'Ver original'}</span>
            </button>
            <a
              href={resultImage}
              download={`vestidor-${variant?.sku || 'outfit'}.jpg`}
              target="_blank"
              rel="noreferrer"
              className="btn-photo-secondary"
            >
              <Download size={15} />
              <span>Descargar</span>
            </a>
          </>
        )}

        <button
          type="button"
          className="btn-photo-primary"
          onClick={handleGenerateTryOn}
          disabled={isProcessing || !personImage}
        >
          <Sparkles size={15} />
          <span>{isProcessing ? 'Procesando…' : resultImage ? 'Volver a probar' : 'Probarme prenda con IA'}</span>
        </button>
      </div>
    </div>
  );
};
