# Auditoría del Frontend Web (`frontend/`)

> Aplicación SPA + PWA construida con **React 19.2**, **Vite 8.2**, **React Router DOM 7.18**, **TypeScript 6.0** y **Axios 1.20**.

## 1. Arquitectura de Rutas (`frontend/src/App.tsx`)

### 1.1 Portal SaaS Público y Super Administrador
| Ruta | Componente / Redirección | Protección |
|---|---|---|
| `/` | `SaasLandingPage` | Pública |
| `/saas/payment-return` | `SaasPaymentReturnPage` | Pública (retorno Stripe/Stereum) |
| `/saas/login` (alias `/saas-login`, `/super-admin/login`) | `SaasLoginPage` | Pública |
| `/saas-admin` | `SaasAdminLayout` (redirige a `dashboard`) | Validación de `saas_token` y `rolGlobal === 'SUPER_ADMIN'` en `useEffect` |
| `/saas-admin/dashboard` | `SaasDashboardPage` | Super Admin |
| `/saas-admin/monitoring` | `SaasMonitoringPage` | Super Admin |
| `/saas-admin/plans` | `SaasPlansPage` | Super Admin |
| `/saas-admin/tenants` | `SaasTenantsPage` | Super Admin |
| `/saas-admin/bitacora` | `SaasBitacoraPage` | Super Admin |
| `/saas-admin/backups` | `SaasBackupsPage` | Super Admin |

### 1.2 Vitrina / Tienda por Tenant (`/store/:tenant/*`)
| Ruta | Componente | Protección |
|---|---|---|
| `/store/:tenant` | `TenantHome` (`HomePage key={tenant}`) | Pública |
| `/store/:tenant/catalog` | `CatalogPage` | Pública |
| `/store/:tenant/product/:id` | `ProductDetailPage` | Pública |
| `/store/:tenant/virtual-fitting/:productId` | `VirtualFittingPage` | Pública |
| `/store/:tenant/cart` | `CartPage` | Pública |
| `/store/:tenant/checkout` | `CheckoutPage` | `ProtectedRoute` |
| `/store/:tenant/sucursales` | `BranchesPage` | Pública |
| `/store/:tenant/recommendations` | `RecommendationsPage` | `ProtectedRoute allowedRoles={['Cliente']}` |
| `/store/:tenant/login` | `LoginPage` | Pública |
| `/store/:tenant/register` | `RegisterPage` | Pública |
| `/store/:tenant/forgot-password` | `ForgotPasswordPage` | Pública |
| `/store/:tenant/reset-password` | `ResetPasswordPage` | Pública |

> También existen alias directos (`/urbanly`, `/subversive`, `/aura-sport`, `/aura`, `/dressly`, `/home`, `/catalog`, `/product/:id`, `/vestidor/:productId`, `/bolsa`, `/branches`, `/purchases`, `/reservations`, `/login`, `/register`, `/forgot-password`, `/reset-password`) y rutas protegidas de cliente (`/checkout`, `/mis-compras`, `/recommendations`, `/mis-reservas`, `/profile`).

### 1.3 Panel Administrativo Interno (`/admin/*`) y POS (`/pos`, `/ventas`)
Todas las rutas bajo `/admin` y `/pos` usan `<ProtectedRoute requireStaff>`:

| Sección | Rutas principales (con alias) | Página |
|---|---|---|
| Inicio | `/admin` (y catch-all `*`) | `DashboardIndex` |
| Usuarios y Seguridad | `users`, `roles`, `empleados` / `employees`, `bitacora` | `ManageUsersPage`, `ManageRolesPage`, `ManageEmployeesPage`, `BitacoraPage` |
| Configuración SaaS Tenant | `settings` → `empresa`, `apariencia`, `backups` | `ManageCompanyPage`, `ManageAppearancePage`, `ManageBackupsPage` |
| Catálogo Comercial | `catalog` / `productos` / `gestionar-categorias` / `gestionar-variantes`, `proveedores` | `ManageCatalogPage`, `ManageSuppliersPage` |
| Sucursales e Inventario | `sucursales` / `ciudades` / `branches`, `inventario` / `inventory`, `movimientos` / `movements` | `ManageBranchesPage`, `ManageInventoryPage`, `ManageMovementsPage` |
| Reservas | `reservas` / `gestionar-reservas` | `ManageBranchReservationsPage` |
| Reportes / BI / IA / ML | `dashboard` / `reports`, `reportes` / `reportes-predefinidos`, `reportes-qbe`, `reportes-voz`, `reportes-ml` / `decisiones-ml` | `ReportsDashboardPage` (con `defaultTab`) |
| Devoluciones | `devoluciones` / `gestionar-devoluciones` / `returns` | `ManageReturnsPage` |
| Punto de Venta | `/pos`, `/ventas` | `POSPage` (incluye `OfflinePOSPanel`) |

## 2. Proveedores, Estado y Servicios Clave

- **Jerarquía de Providers (`App.tsx`)**: `BrowserRouter` → `ScrollToTop` → `AuthProvider` → `ShopProvider` → `ConfirmProvider` → `Routes`.
- **Cliente HTTP (`src/services/api/api.ts`)**:
  - `baseURL`: `import.meta.env.VITE_API_URL || '/api'`, timeout `15000ms`.
  - Inyecta `saas_token` para `/saas*` y `accessToken` para el resto de endpoints (excluyendo login).
  - Inyecta `x-tenant-id` usando `normalizeTenant(...) || activeTenant()`.
  - En respuesta `401` (no login, no `/saas`), verifica que el token fallido coincida con el token actual antes de cerrar sesión (evita race conditions tras re-login) y redirige a `customerLoginPath(...)` con `?redirect=`.
- **Resolución de Tenant (`src/services/api/tenant.ts`)**:
  - `loginDestination()` previene open redirects (valida que `requested` comience con `/` y no con `//` ni `\`), bloquea saltos cruzados entre tenants y evita que clientes entren a `/admin` o `/pos`.
- **Protección de Rutas (`ProtectedRoute.tsx`)**:
  - Evalúa `isAuthenticated`, `isLoading`, `requireStaff` y `allowedRoles`.
  - Nota: la autorización real siempre reside en backend (`JwtAuthGuard` + `FunctionGuard`); en frontend es UX/navegación.
- **Módulo `SaasAdminLayout.tsx`**:
  - Verifica `saas_token` dentro de `useEffect` (renderiza brevemente el cascarón del layout antes de redirigir si no hay token). Recomendación: extraer un `SaasProtectedRoute` con estado de carga para evitar parpadeo visual.

## 3. Subsistemas Destacados

1. **POS Offline PWA (`src/services/offline/`)**:
   - `offlineStorage.ts` (IndexedDB), `offlinePOS.ts`, `syncEngine.ts`, `autoPreparation.ts`, `OfflinePOSPanel.tsx` / `.css`.
   - Configuración PWA en `frontend/offline-pwa.ts`, `frontend/public/manifest.webmanifest` y `frontend/vite.config.ts`.
   - Pruebas dedicadas: `npm run test:offline` (`frontend/scripts/test-offline.cjs` y `frontend/tests/offline-storage.html`).
2. **Vestidor Virtual AR + Try-On IA (`CU33-utilizar-vestidor-virtual/`)**:
   - `FittingRoom.tsx`, `GarmentOverlay.tsx`, `PhotoTryOnPanel.tsx` y `utils/elastic-garment-mesh.ts` (Canvas 2D), además de activos `.glb` en `public/models/` y `@mediapipe/tasks-vision` + `three`.
3. **BI y Gráficos Dinámicos QBE (`CU29-consultar-dashboard-reportes/`)**:
   - `DynamicQbeCharts.tsx` renderiza visualizaciones dinámicas asistidas por IA junto con `ReportsDashboardPage.tsx`.
4. **Iconografía**: utiliza `lucide-react` (librería SVG limpia). Verificar que no se introduzcan emojis en cadenas de UI o alertas.

## 4. Hallazgos y Deuda Técnica en Frontend

- **Uso masivo de `any`**: parte de las 700 ocurrencias totales del repositorio se concentran en hooks/servicios/páginas del frontend.
- **Trazas `console.*` en producción**: múltiples hooks (`useCatalog`, `useBranches`, `useInventory`, `useMovements`, `ShopContext`) conservan llamadas `console.*`.
- **Tokens en `localStorage`**: `accessToken` y `saas_token` residen en `localStorage` (expuestos si ocurre XSS). Evaluar cookies `HttpOnly` + `Secure` + `SameSite` en futuras iteraciones.
- **Duplicación de rutas alias**: `App.tsx` mantiene decenas de alias en español/inglés para `/admin/*` y `/store/:tenant/*`. Conviene centralizar constantes de rutas en `src/app/router/` (actualmente con `.gitkeep`).
- **Archivos grandes**: `CompanySettingsTab.tsx` supera las 1300 líneas; conviene modularizar en subcomponentes.
- **Carpetas vacías con `.gitkeep`**: `src/app/providers`, `src/app/router`, `src/store`, `src/utils`, `src/shared/constants`, `src/shared/enums`, `src/shared/types`.
