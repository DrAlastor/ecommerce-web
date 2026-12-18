# Auditoría de Funcionalidades por Módulo

> Inventario funcional basado en los archivos reales en `backend/src/modules/`, `frontend/src/modules/` y `ecommerce-movil/src/modules/`.

## 1. Matriz de Módulos del Sistema

| Módulo Backend | Controladores | Endpoints | Frontend Web | App Móvil | Estado |
|---|---:|---:|---|---|---|
| `core` (`AppController`) | 1 | 2 | — | — | Operativo (health check público `/db-check`) |
| `saas` | 7 | 21 | `src/modules/saas/`, `/saas-admin/*`, `/saas/login`, `SaasLandingPage` | `SaasSuperAdminScreen` (básico) | Operativo con persistencia JSON híbrida |
| `users-security` | 11 | 42 | `CU01–CU10` completo | `CU01–CU03` (auth/perfil/password) | Operativo (alertas en `CU07` y `CU09`) |
| `catalog` | 5 | 59 | `CU11–CU15` completo | `CU08, CU09, CU12` | Operativo |
| `branches-inventory` | 4 | 23 | `CU16–CU19` completo | `CU14` (consulta sucursales) | Operativo |
| `reservations` | 1 | 10 | `CU20–CU22` completo | `MyReservations` | Operativo |
| `sales-billing` | 8 | 39 | `CU23–CU28` + POS Offline + SaaS Checkout | `Cart`, `Checkout`, `MyPurchases`, `PaymentModal` | Operativo (revisar `FunctionGuard` en `CU25–CU28`) |
| `mobile-experience` | 1 | 5 | `CU33` (AR Canvas 2D + 3D + Try-On IA) | `CU25` (vestidor virtual) | Operativo (alerta SSRF en `garment-image`) |
| `reports-dashboard` | 1 | 16 | `CU29` (tabs: dashboard, predefinidos, QBE, voz, ML) | — | Operativo (incluye exportación PDF/Excel y gráficos IA) |
| `notifications` | 1 | 3 | — | `notification.service.ts` (FCM) | Operativo (**sin autenticación — riesgo crítico**) |
| **Total** | **40** | **220** | — | — | — |

## 2. Detalle Funcional por Módulo

### 2.1 SaaS y Multi-Tenancy (`saas` + `sales-billing/saas-checkout`)
- **Auth Super Admin (`saas-auth`)**: login independiente (`/saas/auth/login`) con `SaasSuperAdminGuard` y almacenamiento de usuarios maestros en `backend/data/saas_master_users.json`.
- **Planes de Suscripción (`CU02`)**: CRUD de planes desde `/saas-admin/plans`. Planes configurados actualmente en `backend/data/saas_plans.json`:
  - `PRUEBA` (IA reportes: no, ML: sí)
  - `BASICO` (IA reportes: no, ML: sí)
  - `PREMIUM` (IA reportes: sí, ML: sí)
  - `CORPORATIVO` (IA reportes: sí, ML: sí)
  - `EMPRESARIAL` (IA reportes: sí, ML: sí)
- **Dashboard Super Admin (`CU04`)**: métricas consolidadas globales.
- **Monitoreo de Tenants (`CU05`)**: ping a PostgreSQL por tenant, tamaño físico en disco (`pg_database_size`), conexiones activas (`pg_stat_activity`), conteo de tablas, reset de pool, purga de caché, cambio de estado y actualización de cuotas.
- **Tenants / Bitácora / Backups SaaS**: listado/edición de tenants, auditoría consolidada y respaldo/restauración multi-tenant.
- **Checkout de Planes (`saas-checkout.controller.ts`)**: integración con **Stripe Checkout** y **Stereum** (QR boliviano / cripto / stablecoins).

### 2.2 Usuarios y Seguridad (`users-security`)
- **CU01 Acceso**: login con JWT (incluye claim `tenant`) y logout.
- **CU02 Perfil**: registro de clientes, consulta y edición de perfil.
- **CU03 Contraseña**: cambio autenticado, solicitud de recuperación (`forgot`) y restablecimiento (`reset`) mediante `token_recuperacion`.
- **CU04 Usuarios**: listado, consulta, edición administrativa y cambio de estado.
- **CU05 Roles y Permisos**: árbol de módulos/funciones y asignación granular `rol_funcion` (Lectura / Edición). Evaluado dinámicamente en `FunctionGuard` con soporte de alias.
- **CU06 Empleados**: CRUD de empleados, asignación de roles y sucursales (`empleado_sucursal`).
- **CU07 Empresas**: registro público de nuevo tenant (`POST /register`), consulta pública de vitrina, consulta/actualización de datos corporativos del tenant.
- **CU08 Apariencia**: personalización visual por tenant con presets y almacenamiento dual (archivo/BD en `appearance-storage.service.ts`).
- **CU09 Backups y Restore**: generación, listado, descarga, restauración desde ID o archivo subido (JSON hasta 50 MB).
- **CU10 Bitácora**: consulta paginada y estadísticas de auditoría (`bitacora`).

### 2.3 Catálogo, Proveedores e IA (`catalog`)
- **CU11 Catálogo público**: productos paginados con filtros dinámicos (`categoria`, `coleccion`, `temporada`, `talla`, `color`, `genero`, precio).
- **CU12 Detalle y disponibilidad**: ficha técnica completa, variantes y stock por sucursal.
- **CU13 Administración de catálogo**: CRUD completo (40 endpoints) de productos, variantes, imágenes (con principal), categorías jerárquicas, tallas, colores, temporadas, colecciones, guías de tallas y promociones.
- **CU14 Proveedores y órdenes de compra**: CRUD de proveedores, vinculación proveedor-producto, órdenes de compra, cambios de estado y recepción de mercadería.
- **CU15 Recomendaciones IA**: motor externo configurable (`AI_RECOMMENDATIONS_URL`) con fallback local sobre datos reales del catálogo; usa `OptionalJwtAuthGuard`.

### 2.4 Sucursales e Inventario (`branches-inventory`)
- **CU16 Ciudades y sucursales (admin)**: CRUD completo y metadata.
- **CU17 Consulta pública**: ciudades y sucursales activas.
- **CU18 Inventario**: consulta de existencias (`stock_disponible`, `stock_reservado`, `stock_minimo`) con filtros y detalle.
- **CU19 Movimientos de inventario**: registro y auditoría de entradas, salidas y ajustes vinculados al empleado.

### 2.5 Reservas (`reservations`)
- **CU20 Realizar reserva**: consulta de disponibilidad por sucursal y creación de reserva con código único (`reserva` + `detalle_reserva`).
- **CU21 Consultar / cancelar reserva**: vista de cliente (`my-reservations`) y cancelación.
- **CU22 Gestionar reservas en sucursal**: vista de personal filtrado por sucursales asignadas y cambio de estado.

### 2.6 Ventas, Facturación y POS Offline (`sales-billing`)
- **CU23 Carrito de compras**: obtención, agregado, edición de cantidad, eliminación, limpieza y sincronización de carrito de invitado.
- **CU24 Compra digital**: `payment-intent`, sesión/confirmación Stripe, procesamiento de compra y recibo.
- **CU25 Historial de compras**: consulta de compras del cliente y detalle.
- **CU26 Pagos y facturación**: procesamiento de pagos, ventas pendientes y generación de facturas/recibos.
- **CU27 Venta presencial (POS) + Offline**:
  - Online: consulta de sucursales, productos, búsqueda de clientes, registro de venta, sesión Stripe e historial.
  - Offline (`offline.controller.ts`): preparación de catálogo/sesión de caja (`prepare`, `catalog`), sincronización idempotente (`sync` con `payload_hash` y `pg_advisory_xact_lock`), consulta de incidencias (`incidents`), recuperación (`recover`), resolución administrativa (`operations/:id/resolve`) y cierre/arqueo de caja (`cash/:id`, `cash/:id/close`).
- **CU28 Devoluciones**: creación, búsqueda de venta por término, listado de cliente/admin, detalle y cambio de estado.

### 2.7 Experiencia Móvil / Vestidor Virtual (`mobile-experience`)
- **CU33 (Web) / CU25 (Móvil)**: consulta de variantes AR con `modelo_3d_url`, proxy CORS para textura de prenda (`garment-image`), vestidor Canvas 2D con malla elástica (`elastic-garment-mesh.ts`), Try-On fotográfico con Google Gemini (`try-on-photo`) y registro de interacción (`cliente_interaccion_ia` con JWT, sin almacenar fotos del usuario).

### 2.8 Inteligencia de Negocios y Reportes (`reports-dashboard`)
- **CU29 Dashboard gerencial**: KPIs y gráficas operativas con autorización por sucursal.
- **CU30 Reportes predefinidos**: generación y exportación PDF/Excel (`pdfkit`, `exceljs`).
- **CU31/CU32 Reportes QBE + Gráficos dinámicos**: metadata de entidades, ejecución de consultas QBE, interpretación en lenguaje natural (`qbe-nlp.service.ts`), gráficos dinámicos asistidos por IA (`DynamicQbeCharts.tsx`) y exportación multiformato.
- **CU33 Reportes por voz / IA / ML**: transcripción (`transcribe`), síntesis (`tts`), análisis ejecutivo (`analyze`), chat analítico (`chat` con rankings de productos/empleados/sucursales), predicciones de demanda (`predictions`), clustering RFM (`rfm-clusters`) y simulaciones Monte Carlo (`scenarios`).

### 2.9 Notificaciones Push (`notifications`)
- Registro de tokens de dispositivo (`FCM`), listado de tokens y envío de notificaciones de prueba (individual, por usuario o broadcast). **Pendiente de proteger con autenticación y autorización.**

## 3. Capacidades Offline Detectadas

- **Web (`frontend/src/services/offline/`)**: PWA (`manifest.webmanifest`, `offline-pwa.ts`), almacenamiento local en IndexedDB (`offlineStorage.ts`), auto-preparación de catálogo POS sin abrir caja (`autoPreparation.ts`), operaciones locales (`offlinePOS.ts`), motor de sincronización idempotente (`syncEngine.ts`) y panel `OfflinePOSPanel.tsx`.
- **Móvil (`ecommerce-movil/src/services/offline/`)**: caché de lecturas (`readCache.ts`) ligada a `{server, tenant, account}`, caché de imágenes locales (`assets.ts`, `OfflineImage.tsx`), borrador de carrito offline (`cartDraft.ts`), detección de conectividad (`connectivity.ts`), banner y manejo de invalidación de sesión (`sessionEvents.ts`).

## 4. Documentación Preexistente en Raíz

| Archivo | Propósito |
|---|---|
| `README.md` | Presentación general del proyecto ecommerce multi-tenant |
| `OFFLINE_OPERACION.md` | Guía operativa del POS offline y cierre de caja |
| `PLAN_APLICACION_MOVIL.md` | Plan de implementación móvil |
| `PLAN_MAESTRO_OFFLINE_WEB_MOVIL.md` | Arquitectura maestra offline web y móvil |
| `PLAN_MEJORA_QBE_IA_GRAFICOS.md` | Plan de gráficos dinámicos asistidos por IA en QBE |
| `PLAN_OFFLINE_PWA_CIERRE_CAJA.md` | Plan de PWA offline y arqueo de caja |
| `REGISTRO_SAAS_CONFIGURACION.md` | Configuración de registro SaaS y pagos |
| `REPORTES_VOZ_CONFIGURACION.md` | Configuración de reportes por voz |
