/**
 * @caso-de-uso CU09 — Consultar detalle y disponibilidad de producto
 * @subsistema Catálogo e Inventario
 * @capa Boundary — Frontend web
 * @responsabilidad Representa la pantalla principal de Frontend web; compone la interfaz e inicia las acciones del caso de uso.
 * @secuencia Cliente -> detalle del producto -> controlador de detalle -> servicios de catálogo e inventario -> Producto/Variante/Inventario/Sucursal.
 */
import React, { useState } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { useProductDetail } from '../hooks/useProductDetail';
import { ProductGallery } from '../components/ProductGallery/ProductGallery';
import { ProductInfo } from '../components/ProductInfo/ProductInfo';
import { VariantSelector } from '../components/VariantSelector/VariantSelector';
import { ProductActions } from '../components/ProductActions/ProductActions';
import { BranchAvailability } from '../components/BranchAvailability/BranchAvailability';
import { VirtualFittingBadge } from '../components/VirtualFittingBadge/VirtualFittingBadge';
import { SizeGuideModal } from '../components/SizeGuideModal/SizeGuideModal';
import {
  ReservationModal,
  ReservationReceiptModal,
  type ReservationReceipt,
} from '../../../../reservations/use-cases/CU20-realizar-reserva-prendas';
import { Navbar } from '../../../../../components/layout/Navbar';
import { CartDrawer } from '../../../../../components/shop/CartDrawer';
import { WishlistDrawer } from '../../../../../components/shop/WishlistDrawer';
import { useShop } from '../../../../../context/ShopContext';
import { RefreshCw, AlertCircle } from 'lucide-react';
import './ProductDetailPage.css';

export const ProductDetailPage: React.FC = () => {
  const { toastMessage, setIsCartOpen } = useShop();
  const [isReservationOpen, setIsReservationOpen] = useState<boolean>(false);
  const [currentReceipt, setCurrentReceipt] = useState<ReservationReceipt | null>(null);

  const {
    product,
    galleryImages,
    isLoading,
    errorMessage,
    selectedColorId,
    setSelectedColorId,
    selectedTallaId,
    setSelectedTallaId,
    selectedVariant,
    quantity,
    setQuantity,
    activeImageIndex,
    setActiveImageIndex,
    isSizeGuideOpen,
    setIsSizeGuideOpen,
    activeTab,
    setActiveTab,
    currentPrice,
    originalPrice,
    hasDiscount,
    discountPercent,
    isAvailable,
    isFavorited,
    fetchProduct,
    handleAddToCart,
    handleToggleWishlist,
    navigate,
  } = useProductDetail();

  const params = useParams<{ id: string; tenant?: string }>();
  const location = useLocation();

  const rawTenant = params.tenant || 
    (location.pathname.startsWith('/store/') ? location.pathname.split('/')[2] : 
     (localStorage.getItem('tenantKey') || 'dressly'));

  const currentTenant = rawTenant === 'subversive-urban' || rawTenant === 'subversive' 
    ? 'urbanly' 
    : (rawTenant === 'aura' ? 'aura-sport' : (rawTenant === 'fashionstore' ? 'dressly' : rawTenant));

  const storeHome = `/store/${currentTenant}`;
  const catalogUrl = `/store/${currentTenant}/catalog`;

  if (isLoading) {
    return (
      <div className="product-detail-page">
        <Navbar />
        <div className="product-detail-loading">
          <RefreshCw size={36} className="spin" />
          <p>Cargando información completa del producto...</p>
        </div>
      </div>
    );
  }

  if (errorMessage || !product) {
    return (
      <div className="product-detail-page">
        <Navbar />
        <div className="product-detail-error">
          <AlertCircle size={44} color="#DC2626" />
          <h2>Producto no disponible</h2>
          <p>{errorMessage || 'No se encontró la información del producto solicitado.'}</p>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button type="button" className="btn-detail-retry" onClick={fetchProduct}>
              Reintentar
            </button>
            <button type="button" className="btn-detail-back" onClick={() => navigate(catalogUrl)}>
              Volver al Catálogo
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Identificar si el producto cuenta con modelo 3D disponible (a nivel de prenda o cualquiera de sus variantes)
  const has3DModel = Boolean(
    product.tiene_modelo_3d ||
    selectedVariant?.modelo_3d_url ||
    product.variantes.some((v) => Boolean(v.modelo_3d_url))
  );

  const active3DModelUrl =
    selectedVariant?.modelo_3d_url ||
    product.variantes.find((v) => Boolean(v.modelo_3d_url))?.modelo_3d_url ||
    null;

  return (
    <div className="product-detail-page">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="toast-notification">
          <span className="toast-icon">✨</span>
          <span className="toast-text">{toastMessage}</span>
          <button className="toast-view-cart" onClick={() => setIsCartOpen(true)}>
            Ver bolsa
          </button>
        </div>
      )}

      {/* Navegación y Drawers */}
      <Navbar />
      <CartDrawer />
      <WishlistDrawer />

      <main className="product-detail-main">
        <div className="product-detail-grid">
          {/* Columna Izquierda: Galería */}
          <ProductGallery
            images={galleryImages}
            activeImageIndex={activeImageIndex}
            onSelectImage={setActiveImageIndex}
            hasDiscount={hasDiscount}
            discountPercent={discountPercent}
            collectionName={product.coleccion?.nombre}
            has3DModel={has3DModel}
            isFavorited={isFavorited}
            onToggleFavorite={handleToggleWishlist}
          />

          {/* Columna Derecha: Información y Selectores */}
          <div className="product-details-content">
            <ProductInfo
              product={product}
              currentPrice={currentPrice}
              originalPrice={originalPrice}
              hasDiscount={hasDiscount}
              discountPercent={discountPercent}
              selectedSku={selectedVariant?.sku}
              onNavigateHome={() => navigate(storeHome)}
              onNavigateCatalog={() => navigate(catalogUrl)}
            />

            {/* Selector de Talla y Color */}
            <VariantSelector
              colores={product.colores_disponibles}
              tallas={product.tallas_disponibles}
              variantes={product.variantes}
              selectedColorId={selectedColorId}
              selectedTallaId={selectedTallaId}
              hasSizeGuide={product.guia_tallas.length > 0}
              onSelectColor={setSelectedColorId}
              onSelectTalla={setSelectedTallaId}
              onOpenSizeGuide={() => setIsSizeGuideOpen(true)}
            />

            {/* Acceso directo a Vestidor Virtual AR e IA (CU25) - Solo prendas de vestir (sin accesorios/bolsos/calzado) */}
            <VirtualFittingBadge
              model3dUrl={active3DModelUrl}
              isVisible={Boolean(
                product &&
                  !/accesorio|bolso|cartera|mochila|clutch|tote|zapato|zapatilla|sandalia|mocasin|calzado|bota|gafa|lente|cinturon|gorra|sombrero|reloj|joya/i.test(
                    `${product.categoria?.nombre || ''} ${product.nombre || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
                  ),
              )}
              onOpenFitting={() => {
                const params = new URLSearchParams();
                if (selectedTallaId) params.set('talla', String(selectedTallaId));
                if (selectedColorId) params.set('color', String(selectedColorId));
                const qs = params.toString() ? `?${params.toString()}` : '';
                navigate(`/store/${currentTenant}/virtual-fitting/${product.id_producto}${qs}`);
              }}
            />

            {/* Acciones de Compra y Reserva */}
            <ProductActions
              quantity={quantity}
              isAvailable={isAvailable}
              hasSelectedVariant={Boolean(selectedVariant)}
              onQuantityChange={setQuantity}
              onAddToCart={handleAddToCart}
              onReserve={() => {
                const token = localStorage.getItem('accessToken');
                if (!token) {
                  navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
                  return;
                }
                setIsReservationOpen(true);
              }}
            />

            {/* Pestañas de Detalle Adicional */}
            <div className="product-tabs-container">
              <div className="tabs-nav-bar">
                <button
                  type="button"
                  className={`tab-nav-btn ${activeTab === 'descripcion' ? 'active' : ''}`}
                  onClick={() => setActiveTab('descripcion')}
                >
                  Descripción & Cuidados
                </button>
                <button
                  type="button"
                  className={`tab-nav-btn ${activeTab === 'sucursales' ? 'active' : ''}`}
                  onClick={() => setActiveTab('sucursales')}
                >
                  Disponibilidad en Tiendas ({selectedVariant?.disponibilidad_sucursales.length || 0})
                </button>
                {product.guia_tallas.length > 0 && (
                  <button
                    type="button"
                    className={`tab-nav-btn ${activeTab === 'guia' ? 'active' : ''}`}
                    onClick={() => setActiveTab('guia')}
                  >
                    Guía de Tallas
                  </button>
                )}
              </div>

              {/* Contenido de la pestaña activa */}
              {activeTab === 'descripcion' && (
                <div className="tab-pane-description" style={{ fontSize: '0.9rem', color: '#4B5563', lineHeight: 1.6 }}>
                  <p>{product.descripcion || 'Sin descripción detallada proporcionada para este producto.'}</p>
                  <ul style={{ marginTop: '0.75rem', paddingLeft: '1.25rem' }}>
                    <li>Prenda confeccionada con estándares de alta costura contemporánea.</li>
                    <li>Lavar a mano con agua fría o en ciclo delicado.</li>
                    <li>No usar blanqueadores abrasivos. Plancha suave si es necesario.</li>
                  </ul>
                </div>
              )}

              {activeTab === 'sucursales' && (
                <BranchAvailability
                  sucursales={selectedVariant?.disponibilidad_sucursales || []}
                  selectedTalla={selectedVariant?.talla.codigo}
                  selectedColor={selectedVariant?.color.nombre}
                />
              )}

              {activeTab === 'guia' && product.guia_tallas.length > 0 && (
                <div>
                  <button
                    type="button"
                    style={{
                      padding: '0.5rem 1rem',
                      borderRadius: '8px',
                      border: '1px solid #D1D5DB',
                      backgroundColor: '#FFFFFF',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      marginBottom: '1rem',
                    }}
                    onClick={() => setIsSizeGuideOpen(true)}
                  >
                    Abrir tabla comparativa de tallas
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Modal Guía de Tallas */}
      <SizeGuideModal
        isOpen={isSizeGuideOpen}
        categoryName={product.categoria.nombre}
        guideItems={product.guia_tallas}
        onClose={() => setIsSizeGuideOpen(false)}
      />

      {/* Modal de Reserva CU17 */}
      {isReservationOpen && selectedVariant && (
        <ReservationModal
          isOpen={isReservationOpen}
          onClose={() => setIsReservationOpen(false)}
          product={product}
          selectedVariant={selectedVariant}
          initialQuantity={quantity}
          onReservationSuccess={(receipt: ReservationReceipt) => {
            setIsReservationOpen(false);
            setCurrentReceipt(receipt);
          }}
          onRequireAuth={() => {
            setIsReservationOpen(false);
            navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
          }}
        />
      )}

      {/* Comprobante de Reserva CU17 */}
      {currentReceipt && (
        <ReservationReceiptModal
          receipt={currentReceipt}
          onClose={() => setCurrentReceipt(null)}
        />
      )}
    </div>
  );
};

export default ProductDetailPage;
