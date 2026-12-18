# Catálogo Completo de Rutas de la API (Backend NestJS)

> Inventario extraído directamente de los controladores en `backend/src/**/*.controller.ts` (rama `livison`, commit `5bb5b73`).
> Nota: `backend/src/main.ts` incluye un middleware que elimina el prefijo `/api` entrante, por lo que todas las rutas responden tanto en `/<ruta>` como en `/api/<ruta>`.
> Nota de formato: no se usan emojis en este documento.

## Resumen General

- **Total de controladores:** 40
- **Total de endpoints:** 220

| Módulo | Controladores | Endpoints |
|---|---:|---:|
| `branches-inventory` | 4 | 23 |
| `catalog` | 5 | 59 |
| `core` | 1 | 2 |
| `mobile-experience` | 1 | 5 |
| `notifications` | 1 | 3 |
| `reports-dashboard` | 1 | 16 |
| `reservations` | 1 | 10 |
| `saas` | 7 | 21 |
| `sales-billing` | 8 | 39 |
| `users-security` | 11 | 42 |

## Alertas de Seguridad Rápidas en Rutas

- **`notifications`** *(corregido)*: `POST /notifications/device-token` exige `JwtAuthGuard`; `GET /notifications/device-tokens` y `POST /notifications/test-push` exigen `SaasSuperAdminGuard`.
- **`virtual-fitting`** *(SSRF corregido)*: `GET /virtual-fitting/garment-image` usa `safeFetchGarmentImage` (allowlist, bloqueo DNS privado, sin SVG, límite 10 MB). Pendiente: evaluar guard/rate limit en `POST /virtual-fitting/try-on-photo`.
- **`users-security/company`** *(corregido)*: `GET /users-security/company/all` exige `SaasSuperAdminGuard`; `GET`/`PUT /users-security/company` validan estrictamente contra `getTenantId()`.
- **`sales-billing/purchases`, `payments`, `pos`, `pos/offline`, `returns`**: protegidos con `JwtAuthGuard`, pero sin `FunctionGuard` ni `@FunctionRequired` a nivel de controlador.
- **`sales-billing/saas`**: `POST /sales-billing/saas/stereum/create-charge` y `POST /sales-billing/saas/create-checkout-session` son públicos (onboarding SaaS); requieren rate limiting y validación estricta de precios/planes del lado servidor.
- **`GET /db-check`**: público, revela motor de base de datos y conteo de registros de `ciudad`.

## Módulo: `branches-inventory`

### `backend/src/modules/branches-inventory/use-cases/CU16-gestionar-ciudades-sucursales/branches-admin.controller.ts`
- **Prefijo:** `/branches-inventory/admin` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 13

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/branches-inventory/admin/cities/simple` | `findCitiesSimple` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Lectura |
| `GET` | `/branches-inventory/admin/cities` | `findAllCities` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Lectura |
| `GET` | `/branches-inventory/admin/cities/:id` | `findCityById` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Lectura |
| `POST` | `/branches-inventory/admin/cities` | `createCity` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Edicion |
| `PUT` | `/branches-inventory/admin/cities/:id` | `updateCity` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Edicion |
| `DELETE` | `/branches-inventory/admin/cities/:id` | `deleteCity` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Edicion |
| `GET` | `/branches-inventory/admin/branches/metadata` | `getBranchesMetadata` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Lectura |
| `GET` | `/branches-inventory/admin/branches` | `findAllBranches` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Lectura |
| `GET` | `/branches-inventory/admin/branches/:id` | `findBranchById` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Lectura |
| `POST` | `/branches-inventory/admin/branches` | `createBranch` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Edicion |
| `PUT` | `/branches-inventory/admin/branches/:id` | `updateBranch` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Edicion |
| `PATCH` | `/branches-inventory/admin/branches/:id/status` | `updateBranchStatus` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Edicion |
| `DELETE` | `/branches-inventory/admin/branches/:id` | `deleteBranch` | `JwtAuthGuard, FunctionGuard` | Gestionar sucursales, Edicion |

### `backend/src/modules/branches-inventory/use-cases/CU17-consultar-sucursales/branches-public.controller.ts`
- **Prefijo:** `/branches-inventory/public` | **Guards de clase:** `Ninguno` | **Endpoints:** 3

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/branches-inventory/public/branches` | `getActiveBranches` | `Público` | — |
| `GET` | `/branches-inventory/public/branches/:id` | `getActiveBranchById` | `Público` | — |
| `GET` | `/branches-inventory/public/cities` | `getActiveCities` | `Público` | — |

### `backend/src/modules/branches-inventory/use-cases/CU18-consultar-inventario/inventory.controller.ts`
- **Prefijo:** `/branches-inventory/admin/inventory` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 3

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/branches-inventory/admin/inventory/metadata` | `getMetadata` | `JwtAuthGuard, FunctionGuard` | Gestionar inventario, Lectura |
| `GET` | `/branches-inventory/admin/inventory` | `getInventory` | `JwtAuthGuard, FunctionGuard` | Gestionar inventario, Lectura |
| `GET` | `/branches-inventory/admin/inventory/:id` | `getInventoryDetail` | `JwtAuthGuard, FunctionGuard` | Gestionar inventario, Lectura |

### `backend/src/modules/branches-inventory/use-cases/CU19-gestionar-movimientos-inventario/movements.controller.ts`
- **Prefijo:** `/branches-inventory/admin/movements` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 4

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/branches-inventory/admin/movements/metadata` | `getMovementMetadata` | `JwtAuthGuard, FunctionGuard` | Gestionar movimientos de inventario, Lectura |
| `GET` | `/branches-inventory/admin/movements/:id` | `getMovementDetail` | `JwtAuthGuard, FunctionGuard` | Gestionar movimientos de inventario, Lectura |
| `GET` | `/branches-inventory/admin/movements` | `getMovements` | `JwtAuthGuard, FunctionGuard` | Gestionar movimientos de inventario, Lectura |
| `POST` | `/branches-inventory/admin/movements` | `createMovement` | `JwtAuthGuard, FunctionGuard` | Gestionar movimientos de inventario, Edicion |

## Módulo: `catalog`

### `backend/src/modules/catalog/use-cases/CU11-consultar-catalogo-productos/catalog.controller.ts`
- **Prefijo:** `/catalog` | **Guards de clase:** `Ninguno` | **Endpoints:** 2

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/catalog/products` | `getCatalog` | `Público` | — |
| `GET` | `/catalog/filters` | `getFilters` | `Público` | — |

### `backend/src/modules/catalog/use-cases/CU12-consultar-detalle-disponibilidad/product-detail.controller.ts`
- **Prefijo:** `/catalog/products` | **Guards de clase:** `Ninguno` | **Endpoints:** 1

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/catalog/products/:id` | `getProductDetail` | `Público` | — |

### `backend/src/modules/catalog/use-cases/CU13-gestionar-catalogo-productos/catalog-admin.controller.ts`
- **Prefijo:** `/catalog/admin` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 40

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/catalog/admin/metadata` | `getMetadata` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Lectura |
| `GET` | `/catalog/admin/products` | `findAllProducts` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Lectura |
| `GET` | `/catalog/admin/products/:id` | `findProductById` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Lectura |
| `POST` | `/catalog/admin/products` | `createProduct` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `PUT` | `/catalog/admin/products/:id` | `updateProduct` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `PATCH` | `/catalog/admin/products/:id/status` | `toggleProductStatus` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `GET` | `/catalog/admin/products/:id/variants` | `findVariantsByProduct` | `JwtAuthGuard, FunctionGuard` | Gestionar variantes, Lectura |
| `POST` | `/catalog/admin/products/:id/variants` | `createVariant` | `JwtAuthGuard, FunctionGuard` | Gestionar variantes, Edición |
| `PUT` | `/catalog/admin/variants/:id` | `updateVariant` | `JwtAuthGuard, FunctionGuard` | Gestionar variantes, Edición |
| `PATCH` | `/catalog/admin/variants/:id/status` | `toggleVariantStatus` | `JwtAuthGuard, FunctionGuard` | Gestionar variantes, Edición |
| `POST` | `/catalog/admin/products/:id/images` | `addProductImage` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `DELETE` | `/catalog/admin/images/:id` | `deleteProductImage` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `PATCH` | `/catalog/admin/products/:productId/images/:imageId/main` | `setMainProductImage` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `GET` | `/catalog/admin/categories` | `findAllCategories` | `JwtAuthGuard, FunctionGuard` | Gestionar categorias, Lectura |
| `POST` | `/catalog/admin/categories` | `createCategory` | `JwtAuthGuard, FunctionGuard` | Gestionar categorias, Edición |
| `PUT` | `/catalog/admin/categories/:id` | `updateCategory` | `JwtAuthGuard, FunctionGuard` | Gestionar categorias, Edición |
| `DELETE` | `/catalog/admin/categories/:id` | `deleteCategory` | `JwtAuthGuard, FunctionGuard` | Gestionar categorias, Edición |
| `GET` | `/catalog/admin/sizes` | `findAllSizes` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Lectura |
| `POST` | `/catalog/admin/sizes` | `createSize` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `DELETE` | `/catalog/admin/sizes/:id` | `deleteSize` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `GET` | `/catalog/admin/colors` | `findAllColors` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Lectura |
| `POST` | `/catalog/admin/colors` | `createColor` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `PUT` | `/catalog/admin/colors/:id` | `updateColor` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `DELETE` | `/catalog/admin/colors/:id` | `deleteColor` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `GET` | `/catalog/admin/seasons` | `findAllSeasons` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Lectura |
| `POST` | `/catalog/admin/seasons` | `createSeason` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `PUT` | `/catalog/admin/seasons/:id` | `updateSeason` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `GET` | `/catalog/admin/collections` | `findAllCollections` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Lectura |
| `POST` | `/catalog/admin/collections` | `createCollection` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `PUT` | `/catalog/admin/collections/:id` | `updateCollection` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `DELETE` | `/catalog/admin/collections/:id` | `deleteCollection` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `GET` | `/catalog/admin/size-guides` | `findAllSizeGuides` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Lectura |
| `POST` | `/catalog/admin/size-guides` | `createSizeGuide` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `PUT` | `/catalog/admin/size-guides/:id` | `updateSizeGuide` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `DELETE` | `/catalog/admin/size-guides/:id` | `deleteSizeGuide` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `GET` | `/catalog/admin/promotions` | `findAllPromotions` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Lectura |
| `POST` | `/catalog/admin/promotions` | `createPromotion` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `PUT` | `/catalog/admin/promotions/:id` | `updatePromotion` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `PATCH` | `/catalog/admin/promotions/:id/status` | `togglePromotionStatus` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |
| `POST` | `/catalog/admin/promotions/:id/products` | `assignProductsToPromotion` | `JwtAuthGuard, FunctionGuard` | Gestionar productos, Edición |

### `backend/src/modules/catalog/use-cases/CU14-gestionar-proveedores/suppliers.controller.ts`
- **Prefijo:** `/catalog/admin/suppliers` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 15

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/catalog/admin/suppliers/metadata` | `getMetadata` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Lectura |
| `GET` | `/catalog/admin/suppliers` | `findAll` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Lectura |
| `GET` | `/catalog/admin/suppliers/purchase-orders/list` | `findOrders` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Lectura |
| `GET` | `/catalog/admin/suppliers/purchase-orders/:id` | `findOrderById` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Lectura |
| `POST` | `/catalog/admin/suppliers/purchase-orders` | `createOrder` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Edicion |
| `PATCH` | `/catalog/admin/suppliers/purchase-orders/:id/status` | `updateOrderStatus` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Edicion |
| `POST` | `/catalog/admin/suppliers/purchase-orders/:id/receive` | `receiveOrder` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Edicion |
| `GET` | `/catalog/admin/suppliers/:id` | `findById` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Lectura |
| `POST` | `/catalog/admin/suppliers` | `create` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Edicion |
| `PUT` | `/catalog/admin/suppliers/:id` | `update` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Edicion |
| `DELETE` | `/catalog/admin/suppliers/:id` | `delete` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Edicion |
| `GET` | `/catalog/admin/suppliers/:id/products` | `findProducts` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Lectura |
| `POST` | `/catalog/admin/suppliers/:id/products` | `addProduct` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Edicion |
| `PUT` | `/catalog/admin/suppliers/:supplierId/products/:productId` | `updateProduct` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Edicion |
| `DELETE` | `/catalog/admin/suppliers/:supplierId/products/:productId` | `removeProduct` | `JwtAuthGuard, FunctionGuard` | Gestionar proveedores, Edicion |

### `backend/src/modules/catalog/use-cases/CU15-obtener-recomendaciones-ia/recommendations.controller.ts`
- **Prefijo:** `/catalog/recommendations` | **Guards de clase:** `OptionalJwtAuthGuard` | **Endpoints:** 1

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `POST` | `/catalog/recommendations` | `getRecommendations` | `OptionalJwtAuthGuard` | — |

## Módulo: `core`

### `backend/src/app.controller.ts`
- **Prefijo:** `/` | **Guards de clase:** `Ninguno` | **Endpoints:** 2

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/` | `getHello` | `Público` | — |
| `GET` | `/db-check` | `dbCheck` | `Público` | — |

## Módulo: `mobile-experience`

### `backend/src/modules/mobile-experience/use-cases/CU33-utilizar-vestidor-virtual/virtual-fitting.controller.ts`
- **Prefijo:** `/virtual-fitting` | **Guards de clase:** `Ninguno` | **Endpoints:** 5

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/virtual-fitting/variant/:variantId` | `getVariantForFitting` | `Público` | — |
| `GET` | `/virtual-fitting/product/:productId/ar-variants` | `getArVariants` | `Público` | — |
| `GET` | `/virtual-fitting/garment-image` | `getGarmentImageProxy` | `Público` | — |
| `POST` | `/virtual-fitting/try-on-photo` | `tryOnPhoto` | `Público` | — |
| `POST` | `/virtual-fitting/interaction` | `registerInteraction` | `JwtAuthGuard` | — |

## Módulo: `notifications`

### `backend/src/modules/notifications/notifications.controller.ts`
- **Prefijo:** `/notifications` | **Guards de clase:** `Ninguno` | **Endpoints:** 3

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `POST` | `/notifications/device-token` | `registerToken` | `JwtAuthGuard` | — |
| `GET` | `/notifications/device-tokens` | `getTokens` | `SaasSuperAdminGuard` | — |
| `POST` | `/notifications/test-push` | `testPush` | `SaasSuperAdminGuard` | — |

## Módulo: `reports-dashboard`

### `backend/src/modules/reports-dashboard/use-cases/CU29-consultar-dashboard-reportes/reports-dashboard.controller.ts`
- **Prefijo:** `/reports` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 16

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `POST` | `/reports/ai/transcribe` | `transcribe` | `JwtAuthGuard, FunctionGuard` | Consultar dashboard y reportes, Lectura |
| `GET` | `/reports/branches` | `getAuthorizedBranches` | `JwtAuthGuard, FunctionGuard` | Consultar dashboard y reportes, Lectura |
| `GET` | `/reports/categories` | `getCategories` | `JwtAuthGuard, FunctionGuard` | Consultar dashboard y reportes, Lectura |
| `GET` | `/reports/dashboard` | `getDashboard` | `JwtAuthGuard, FunctionGuard` | Consultar dashboard y reportes, Lectura |
| `GET` | `/reports/generate` | `generateReport` | `JwtAuthGuard, FunctionGuard` | Consultar dashboard y reportes, Lectura |
| `GET` | `/reports/export` | `exportReport` | `JwtAuthGuard, FunctionGuard` | Consultar dashboard y reportes, Lectura |
| `GET` | `/reports/qbe/metadata` | `getQbeMetadata` | `JwtAuthGuard, FunctionGuard` | Gestionar reportes qbe, Lectura |
| `POST` | `/reports/qbe/execute` | `executeQbeQuery` | `JwtAuthGuard, FunctionGuard` | Gestionar reportes qbe, Lectura |
| `POST` | `/reports/qbe/export` | `exportQbeQuery` | `JwtAuthGuard, FunctionGuard` | Gestionar reportes qbe, Lectura |
| `POST` | `/reports/qbe/interpret` | `interpretQbeQuery` | `JwtAuthGuard, FunctionGuard` | Gestionar reportes qbe, Lectura |
| `POST` | `/reports/ai/analyze` | `generateAiReportAnalysis` | `JwtAuthGuard, FunctionGuard` | Consultar dashboard y reportes, Lectura |
| `POST` | `/reports/ai/chat` | `processAiChat` | `JwtAuthGuard, FunctionGuard` | Consultar dashboard y reportes, Lectura |
| `POST` | `/reports/ai/tts` | `synthesizeVoice` | `JwtAuthGuard, FunctionGuard` | Consultar dashboard y reportes, Lectura |
| `GET` | `/reports/ai/predictions` | `getAiDemandPredictions` | `JwtAuthGuard, FunctionGuard` | Consultar dashboard y reportes, Lectura |
| `GET` | `/reports/ai/rfm-clusters` | `getAiRfmClusters` | `JwtAuthGuard, FunctionGuard` | Consultar dashboard y reportes, Lectura |
| `GET` | `/reports/ai/scenarios` | `getAiMonteCarloScenarios` | `JwtAuthGuard, FunctionGuard` | Consultar dashboard y reportes, Lectura |

## Módulo: `reservations`

### `backend/src/modules/reservations/use-cases/CU20-realizar-reserva-prendas/reservations.controller.ts`
- **Prefijo:** `/reservations` | **Guards de clase:** `Ninguno` | **Endpoints:** 10

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/reservations/branch/my-branches` | `getBranchStaffBranches` | `JwtAuthGuard, FunctionGuard` | Gestionar Reserva en Sucursal, Lectura |
| `GET` | `/reservations/branch/list` | `getBranchReservations` | `JwtAuthGuard, FunctionGuard` | Gestionar Reserva en Sucursal, Lectura |
| `PATCH` | `/reservations/branch/:id/status` | `updateBranchReservationStatus` | `JwtAuthGuard, FunctionGuard` | Gestionar Reserva en Sucursal, Edicion |
| `GET` | `/reservations/branch-availability/:variantId` | `getBranchAvailability` | `Público` | — |
| `GET` | `/reservations/availability/:variantId` | `getBranchAvailabilityAlias` | `Público` | — |
| `GET` | `/reservations/my-reservations` | `getMyReservations` | `JwtAuthGuard, FunctionGuard` | Consultar y Cancelar Reserva, Lectura |
| `POST` | `/reservations` | `createReservation` | `JwtAuthGuard, FunctionGuard` | Realizar Reserva de Prendas, Edicion |
| `PATCH` | `/reservations/:id/cancel` | `cancelMyReservation` | `JwtAuthGuard, FunctionGuard` | Consultar y Cancelar Reserva, Lectura |
| `GET` | `/reservations/code/:code` | `getReservationByCode` | `JwtAuthGuard` | — |
| `GET` | `/reservations/:id` | `getReservationById` | `JwtAuthGuard` | — |

## Módulo: `saas`

### `backend/src/modules/saas/use-cases/CU02-gestionar-planes-suscripcion/saas-plans.controller.ts`
- **Prefijo:** `/saas/plans` | **Guards de clase:** `SaasSuperAdminGuard` | **Endpoints:** 5

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/saas/plans` | `findAll` | `SaasSuperAdminGuard` | — |
| `GET` | `/saas/plans/:id` | `findById` | `SaasSuperAdminGuard` | — |
| `POST` | `/saas/plans` | `create` | `SaasSuperAdminGuard` | — |
| `PUT` | `/saas/plans/:id` | `update` | `SaasSuperAdminGuard` | — |
| `DELETE` | `/saas/plans/:id` | `delete` | `SaasSuperAdminGuard` | — |

### `backend/src/modules/saas/use-cases/CU04-gestionar-dashboard-superadmin/saas-dashboard.controller.ts`
- **Prefijo:** `/saas/dashboard` | **Guards de clase:** `SaasSuperAdminGuard` | **Endpoints:** 1

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/saas/dashboard/metrics` | `getDashboardMetrics` | `SaasSuperAdminGuard` | — |

### `backend/src/modules/saas/use-cases/CU05-gestionar-monitoreo-tenant/saas-monitoring.controller.ts`
- **Prefijo:** `/saas/monitoring` | **Guards de clase:** `SaasSuperAdminGuard` | **Endpoints:** 6

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/saas/monitoring/overview` | `getOverview` | `SaasSuperAdminGuard` | — |
| `POST` | `/saas/monitoring/:tenant/ping` | `pingTenant` | `SaasSuperAdminGuard` | — |
| `POST` | `/saas/monitoring/:tenant/reset-pool` | `resetPool` | `SaasSuperAdminGuard` | — |
| `POST` | `/saas/monitoring/:tenant/purge-cache` | `purgeCache` | `SaasSuperAdminGuard` | — |
| `POST` | `/saas/monitoring/:tenant/toggle-status` | `toggleStatus` | `SaasSuperAdminGuard` | — |
| `POST` | `/saas/monitoring/:tenant/update-quota` | `updateQuota` | `SaasSuperAdminGuard` | — |

### `backend/src/modules/saas/use-cases/saas-auth/saas-auth.controller.ts`
- **Prefijo:** `/saas/auth` | **Guards de clase:** `Ninguno` | **Endpoints:** 2

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `POST` | `/saas/auth/login` | `login` | `Público` | — |
| `GET` | `/saas/auth/me` | `me` | `SaasSuperAdminGuard` | — |

### `backend/src/modules/saas/use-cases/saas-backups/saas-backups.controller.ts`
- **Prefijo:** `/saas/backups` | **Guards de clase:** `SaasSuperAdminGuard` | **Endpoints:** 4

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/saas/backups` | `listBackups` | `SaasSuperAdminGuard` | — |
| `POST` | `/saas/backups/:tenantKey/create` | `createBackup` | `SaasSuperAdminGuard` | — |
| `POST` | `/saas/backups/:backupId/restore` | `restoreBackup` | `SaasSuperAdminGuard` | — |
| `DELETE` | `/saas/backups/:backupId` | `deleteBackup` | `SaasSuperAdminGuard` | — |

### `backend/src/modules/saas/use-cases/saas-bitacora/saas-bitacora.controller.ts`
- **Prefijo:** `/saas/bitacora` | **Guards de clase:** `SaasSuperAdminGuard` | **Endpoints:** 1

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/saas/bitacora` | `getBitacora` | `SaasSuperAdminGuard` | — |

### `backend/src/modules/saas/use-cases/saas-tenants/saas-tenants.controller.ts`
- **Prefijo:** `/saas/tenants` | **Guards de clase:** `SaasSuperAdminGuard` | **Endpoints:** 2

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/saas/tenants` | `getAllTenants` | `SaasSuperAdminGuard` | — |
| `PUT` | `/saas/tenants/:tenantKey` | `updateTenant` | `SaasSuperAdminGuard` | — |

## Módulo: `sales-billing`

### `backend/src/modules/sales-billing/saas-checkout.controller.ts`
- **Prefijo:** `/sales-billing/saas` | **Guards de clase:** `Ninguno` | **Endpoints:** 2

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `POST` | `/sales-billing/saas/stereum/create-charge` | `createStereumCharge` | `Público` | — |
| `POST` | `/sales-billing/saas/create-checkout-session` | `createCheckoutSession` | `Público` | — |

### `backend/src/modules/sales-billing/use-cases/CU23-gestionar-carrito-compras/cart.controller.ts`
- **Prefijo:** `/sales-billing/cart` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 6

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/sales-billing/cart` | `getMyCart` | `JwtAuthGuard, FunctionGuard` | Gestionar Carrito de Compras, Lectura |
| `POST` | `/sales-billing/cart/items` | `addToCart` | `JwtAuthGuard, FunctionGuard` | Gestionar Carrito de Compras, Edicion |
| `PATCH` | `/sales-billing/cart/items/:id` | `updateItemQuantity` | `JwtAuthGuard, FunctionGuard` | Gestionar Carrito de Compras, Edicion |
| `DELETE` | `/sales-billing/cart/items/:id` | `removeItem` | `JwtAuthGuard, FunctionGuard` | Gestionar Carrito de Compras, Edicion |
| `DELETE` | `/sales-billing/cart/clear` | `clearCart` | `JwtAuthGuard, FunctionGuard` | Gestionar Carrito de Compras, Edicion |
| `POST` | `/sales-billing/cart/sync` | `syncGuestCart` | `JwtAuthGuard, FunctionGuard` | Gestionar Carrito de Compras, Edicion |

### `backend/src/modules/sales-billing/use-cases/CU24-realizar-compra-digital/digital-purchase.controller.ts`
- **Prefijo:** `/sales-billing/checkout` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 5

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `POST` | `/sales-billing/checkout/payment-intent` | `createPaymentIntent` | `JwtAuthGuard, FunctionGuard` | Realizar Compra Digital, Edicion |
| `POST` | `/sales-billing/checkout/create-stripe-session` | `createStripeSession` | `JwtAuthGuard, FunctionGuard` | Realizar Compra Digital, Edicion |
| `POST` | `/sales-billing/checkout/confirm-stripe-session` | `confirmStripeSession` | `JwtAuthGuard, FunctionGuard` | Realizar Compra Digital, Edicion |
| `POST` | `/sales-billing/checkout/process` | `processPurchase` | `JwtAuthGuard, FunctionGuard` | Realizar Compra Digital, Edicion |
| `GET` | `/sales-billing/checkout/receipt/:id` | `getReceipt` | `JwtAuthGuard, FunctionGuard` | Realizar Compra Digital, Lectura |

### `backend/src/modules/sales-billing/use-cases/CU25-consultar-historial-compras/purchases-history.controller.ts`
- **Prefijo:** `/sales-billing/purchases` | **Guards de clase:** `JwtAuthGuard` | **Endpoints:** 2

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/sales-billing/purchases` | `getPurchases` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/purchases/:id` | `getPurchaseById` | `JwtAuthGuard` | — |

### `backend/src/modules/sales-billing/use-cases/CU26-procesar-pagos-facturacion/payment-billing.controller.ts`
- **Prefijo:** `/sales-billing/payments` | **Guards de clase:** `JwtAuthGuard` | **Endpoints:** 3

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `POST` | `/sales-billing/payments/process` | `processPayment` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/payments/pending` | `getPendingSales` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/payments/invoice/:id` | `getInvoice` | `JwtAuthGuard` | — |

### `backend/src/modules/sales-billing/use-cases/CU27-registrar-venta-presencial/offline.controller.ts`
- **Prefijo:** `/sales-billing/pos/offline` | **Guards de clase:** `JwtAuthGuard` | **Endpoints:** 9

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/sales-billing/pos/offline/catalog` | `catalog` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/pos/offline/incidents` | `incidents` | `JwtAuthGuard` | — |
| `POST` | `/sales-billing/pos/offline/recover` | `recover` | `JwtAuthGuard` | — |
| `POST` | `/sales-billing/pos/offline/operations/:id/resolve` | `resolve` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/pos/offline/cash/:id` | `cash` | `JwtAuthGuard` | — |
| `POST` | `/sales-billing/pos/offline/cash/:id/close` | `closeCash` | `JwtAuthGuard` | — |
| `POST` | `/sales-billing/pos/offline/prepare` | `prepare` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/pos/offline/operations/:id` | `result` | `JwtAuthGuard` | — |
| `POST` | `/sales-billing/pos/offline/sync` | `sync` | `JwtAuthGuard` | — |

### `backend/src/modules/sales-billing/use-cases/CU27-registrar-venta-presencial/presential-sale.controller.ts`
- **Prefijo:** `/sales-billing/pos` | **Guards de clase:** `JwtAuthGuard` | **Endpoints:** 6

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/sales-billing/pos/branches` | `getBranches` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/pos/products` | `getProducts` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/pos/clients` | `searchClients` | `JwtAuthGuard` | — |
| `POST` | `/sales-billing/pos/sales` | `registerSale` | `JwtAuthGuard` | — |
| `POST` | `/sales-billing/pos/stripe-session` | `createStripeSession` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/pos/history` | `getHistory` | `JwtAuthGuard` | — |

### `backend/src/modules/sales-billing/use-cases/CU28-gestionar-devoluciones/returns.controller.ts`
- **Prefijo:** `/sales-billing/returns` | **Guards de clase:** `JwtAuthGuard` | **Endpoints:** 6

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `POST` | `/sales-billing/returns` | `createReturn` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/returns/my-returns` | `getMyReturns` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/returns` | `getAllReturns` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/returns/lookup-sale/:term` | `lookupSale` | `JwtAuthGuard` | — |
| `GET` | `/sales-billing/returns/:id` | `getReturnById` | `JwtAuthGuard` | — |
| `PATCH` | `/sales-billing/returns/:id/status` | `updateReturnStatus` | `JwtAuthGuard` | — |

## Módulo: `users-security`

### `backend/src/modules/users-security/use-cases/CU01-gestionar-acceso/login.controller.ts`
- **Prefijo:** `/auth` | **Guards de clase:** `Ninguno` | **Endpoints:** 1

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `POST` | `/auth/login` | `login` | `Público` | — |

### `backend/src/modules/users-security/use-cases/CU01-gestionar-acceso/logout.controller.ts`
- **Prefijo:** `/auth` | **Guards de clase:** `Ninguno` | **Endpoints:** 1

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `POST` | `/auth/logout` | `logout` | `JwtAuthGuard` | — |

### `backend/src/modules/users-security/use-cases/CU02-gestionar-perfil/profile.controller.ts`
- **Prefijo:** `/auth` | **Guards de clase:** `Ninguno` | **Endpoints:** 3

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `POST` | `/auth/register` | `register` | `Público` | — |
| `GET` | `/auth/profile` | `getProfile` | `JwtAuthGuard` | — |
| `PATCH` | `/auth/profile` | `updateProfile` | `JwtAuthGuard` | — |

### `backend/src/modules/users-security/use-cases/CU03-gestionar-contrasena/password.controller.ts`
- **Prefijo:** `/auth/password` | **Guards de clase:** `Ninguno` | **Endpoints:** 3

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `PATCH` | `/auth/password/change` | `changePassword` | `JwtAuthGuard` | — |
| `POST` | `/auth/password/forgot` | `forgotPassword` | `Público` | — |
| `POST` | `/auth/password/reset` | `resetPassword` | `Público` | — |

### `backend/src/modules/users-security/use-cases/CU04-gestionar-usuarios/usuarios.controller.ts`
- **Prefijo:** `/users-security/users` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 4

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/users-security/users` | `findAll` | `JwtAuthGuard, FunctionGuard` | Gestionar usuarios, Lectura |
| `GET` | `/users-security/users/:id` | `findOne` | `JwtAuthGuard, FunctionGuard` | Gestionar usuarios, Lectura |
| `PATCH` | `/users-security/users/:id/status` | `updateStatus` | `JwtAuthGuard, FunctionGuard` | Gestionar usuarios, Edición |
| `PUT` | `/users-security/users/:id` | `updateAdminData` | `JwtAuthGuard, FunctionGuard` | Gestionar usuarios, Edición |

### `backend/src/modules/users-security/use-cases/CU05-gestionar-roles-permisos/roles.controller.ts`
- **Prefijo:** `/users-security/roles` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 4

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/users-security/roles` | `getRoles` | `JwtAuthGuard, FunctionGuard` | Gestionar roles, Lectura |
| `GET` | `/users-security/roles/modules-tree` | `getModulesTree` | `JwtAuthGuard, FunctionGuard` | Gestionar roles, Lectura |
| `GET` | `/users-security/roles/:id` | `getRoleById` | `JwtAuthGuard, FunctionGuard` | Gestionar roles, Lectura |
| `PUT` | `/users-security/roles/:id/permissions` | `updatePermissions` | `JwtAuthGuard, FunctionGuard` | Gestionar roles, Edición |

### `backend/src/modules/users-security/use-cases/CU06-gestionar-empleados/empleados.controller.ts`
- **Prefijo:** `/users-security/employees` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 7

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/users-security/employees` | `findAll` | `JwtAuthGuard, FunctionGuard` | Gestionar empleados, Lectura |
| `GET` | `/users-security/employees/branches` | `getBranches` | `JwtAuthGuard, FunctionGuard` | Gestionar empleados, Lectura |
| `GET` | `/users-security/employees/roles` | `getEmployeeRoles` | `JwtAuthGuard, FunctionGuard` | Gestionar empleados, Lectura |
| `GET` | `/users-security/employees/:id` | `findOne` | `JwtAuthGuard, FunctionGuard` | Gestionar empleados, Lectura |
| `POST` | `/users-security/employees` | `create` | `JwtAuthGuard, FunctionGuard` | Gestionar empleados, Edición |
| `PUT` | `/users-security/employees/:id` | `update` | `JwtAuthGuard, FunctionGuard` | Gestionar empleados, Edición |
| `PATCH` | `/users-security/employees/:id/status` | `updateStatus` | `JwtAuthGuard, FunctionGuard` | Gestionar empleados, Edición |

### `backend/src/modules/users-security/use-cases/CU07-gestionar-empresas/company.controller.ts`
- **Prefijo:** `/users-security/company` | **Guards de clase:** `Ninguno` | **Endpoints:** 6

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `POST` | `/users-security/company/register` | `registerCompany` | `Público` | — |
| `GET` | `/users-security/company/public` | `getPublicCompanies` | `Público` | — |
| `GET` | `/users-security/company/public/:tenant` | `getPublicCompany` | `Público` | — |
| `GET` | `/users-security/company/all` | `listAllCompanies` | `SaasSuperAdminGuard` | — |
| `GET` | `/users-security/company` | `getCompany` | `JwtAuthGuard, FunctionGuard` | Gestionar empresas, Lectura |
| `PUT` | `/users-security/company` | `updateCompany` | `JwtAuthGuard, FunctionGuard` | Gestionar empresas, Edicion |

### `backend/src/modules/users-security/use-cases/CU08-personalizar-apariencia/appearance.controller.ts`
- **Prefijo:** `/users-security/appearance` | **Guards de clase:** `Ninguno` | **Endpoints:** 4

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/users-security/appearance/public/:tenant` | `getPublicAppearance` | `Público` | — |
| `GET` | `/users-security/appearance/presets` | `getPresets` | `JwtAuthGuard, FunctionGuard` | Personalizar apariencia, Lectura |
| `GET` | `/users-security/appearance` | `getAppearance` | `JwtAuthGuard, FunctionGuard` | Personalizar apariencia, Lectura |
| `PUT` | `/users-security/appearance` | `updateAppearance` | `JwtAuthGuard, FunctionGuard` | Personalizar apariencia, Edicion |

### `backend/src/modules/users-security/use-cases/CU09-gestionar-backups-restore/backup.controller.ts`
- **Prefijo:** `/users-security/backups` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 8

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/users-security/backups` | `listBackups` | `JwtAuthGuard, FunctionGuard` | Gestionar backups y restore, Lectura |
| `POST` | `/users-security/backups` | `createBackup` | `JwtAuthGuard, FunctionGuard` | Gestionar backups y restore, Edicion |
| `POST` | `/users-security/backups/generate` | `generateBackup` | `JwtAuthGuard, FunctionGuard` | Gestionar backups y restore, Edicion |
| `GET` | `/users-security/backups/download/:id` | `downloadBackup` | `JwtAuthGuard, FunctionGuard` | Gestionar backups y restore, Lectura |
| `GET` | `/users-security/backups/:id/download` | `downloadBackupAlt` | `JwtAuthGuard, FunctionGuard` | Gestionar backups y restore, Lectura |
| `POST` | `/users-security/backups/restore` | `restoreBackup` | `JwtAuthGuard, FunctionGuard` | Gestionar backups y restore, Edicion |
| `POST` | `/users-security/backups/restore/:id` | `restoreBackupParam` | `JwtAuthGuard, FunctionGuard` | Gestionar backups y restore, Edicion |
| `POST` | `/users-security/backups/restore-upload` | `restoreUpload` | `JwtAuthGuard, FunctionGuard` | Gestionar backups y restore, Edicion |

### `backend/src/modules/users-security/use-cases/CU10-consultar-bitacora/bitacora.controller.ts`
- **Prefijo:** `/users-security/bitacora` | **Guards de clase:** `JwtAuthGuard, FunctionGuard` | **Endpoints:** 1

| Método | Ruta | Handler | Guards efectivos | `@FunctionRequired` |
|---|---|---|---|---|
| `GET` | `/users-security/bitacora` | `findAll` | `JwtAuthGuard, FunctionGuard` | Consultar bitacora, Lectura |

