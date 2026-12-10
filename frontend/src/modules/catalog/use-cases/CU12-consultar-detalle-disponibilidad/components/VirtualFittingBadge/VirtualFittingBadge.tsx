/**
 * @caso-de-uso CU09 — Consultar detalle y disponibilidad de producto
 * @subsistema Catálogo e Inventario
 * @capa Boundary — Frontend web
 * @responsabilidad Implementa una parte reutilizable de la interfaz de Frontend web y comunica eventos al controlador de presentación.
 * @secuencia Cliente -> detalle del producto -> controlador de detalle -> servicios de catálogo e inventario -> Producto/Variante/Inventario/Sucursal.
 */
import React from 'react';
import { Box, Sparkles, ArrowRight } from 'lucide-react';

interface VirtualFittingBadgeProps {
  model3dUrl?: string | null;
  isVisible?: boolean;
  onOpenFitting?: () => void;
}

export const VirtualFittingBadge: React.FC<VirtualFittingBadgeProps> = ({
  model3dUrl,
  isVisible,
  onOpenFitting,
}) => {
  const shouldShow = isVisible !== undefined ? isVisible : Boolean(model3dUrl);
  if (!shouldShow) return null;

  return (
    <div className="virtual-fitting-card">
      <div className="fitting-icon-wrap">
        <Box size={24} />
      </div>
      <div className="fitting-text-col">
        <div className="fitting-headline">
          <Sparkles size={14} />
          <strong>Vestidor Virtual AR e IA</strong>
        </div>
        <p>
          Pruébate esta prenda en tiempo real con tu cámara o sube una foto para ver cómo te queda con IA.
        </p>
      </div>
      <button
        type="button"
        className="btn-launch-fitting"
        onClick={onOpenFitting}
      >
        <span>Probar en AR / Foto</span>
        <ArrowRight size={15} />
      </button>
    </div>
  );
};
