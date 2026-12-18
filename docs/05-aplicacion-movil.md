# Auditoría de la Aplicación Móvil (`ecommerce-movil/`)

> Repositorio móvil anidado construido con **React Native 0.86.0**, **React 19.2.3**, **React Navigation 7**, **TypeScript 5.8.3** y **Jest 29.6.3**.
> Nota importante: `/ecommerce-movil/` está incluido en `.gitignore`, por lo que se gestiona como repositorio independiente junto al proyecto web.

## 1. Stack y Configuración Principal

| Elemento | Detalle |
|---|---|
| Framework | React Native `0.86.0` (Android configurado con `android/`) |
| Navegación | `@react-navigation/native`, `@react-navigation/native-stack`, `@react-navigation/drawer` |
| Estado / Almacenamiento | Contextos React (`AuthProvider`, `ShopProvider`, `AlertProvider`, `TenantProvider`) + `AsyncStorage` |
| Red y Conectividad | `axios ^1.20.0`, `@react-native-community/netinfo ^12.0.1` |
| Push Notifications | `@react-native-firebase/app ^27.1.1`, `@react-native-firebase/messaging ^27.1.1` |
| Animaciones / Web / Archivos | `react-native-reanimated ^4.6.0`, `react-native-webview ^14.0.1`, `react-native-file-access ^4.0.4` |
| Pruebas | Jest (`__tests__/App.test.tsx`, `offline-api`, `offline-assets`, `offline-cache`, `offline-cart`) |

## 2. Navegación y Pantallas (`ecommerce-movil/App.tsx`)

### Stack Principal (`RootStackParamList`)
| Pantalla | Módulo / CU móvil | Función |
|---|---|---|
| `Home` | Catálogo (`CU08`) | Inicio / catálogo principal |
| `Login` / `Register` | `users-security` (`CU01`, `CU02`) | Acceso y registro |
| `Profile` | `users-security` (`CU02`) | Perfil de cliente |
| `ForgotPassword` / `ResetPassword` | `users-security` (`CU03`) | Recuperación de contraseña |
| `ProductDetail` | `catalog` (`CU09`) | Detalle, galería, stock por sucursal, guía de tallas |
| `Recommendations` | `catalog` (`CU12`) | Recomendaciones de prendas con IA |
| `Branches` | `branches-inventory` (`CU14`) | Consulta/selección de sucursales |
| `Wishlist` | `shop` (`CU12`) | Lista de deseos |
| `Cart` / `Checkout` / `MyPurchases` | `sales-billing` (`CU20–CU23`) | Carrito, pago (tarjeta/QR) e historial |
| `MyReservations` | `reservations` | Reservas del cliente |
| `VirtualFitting` | `mobile-experience` (`CU25`) | Vestidor virtual (calibración, canvas, variantes) |
| Paneles internos | `AdminNavigator`, `AdminDashboardScreen`, `SaasSuperAdminScreen` | Navegación administrativa básica |

## 3. Cliente API y Operación Offline (`src/services/api.ts`)

- **URL fija en código**: `https://dressly-api-gjajasdeb8b0ethf.chilecentral-01.azurewebsites.net` (sin variable de entorno configurable por build/flavor).
- **Aislamiento de Tenant y Sesión**:
  - Inyecta `Authorization: Bearer <accessToken>` y `x-tenant-id` desde `AsyncStorage` (`current_tenant_id`, default `'dressly'`).
  - Cancela la petición si el token cambió antes de enviarse o descarta la respuesta si el tenant o sesión cambiaron durante la consulta (buena práctica defensiva contra contaminación cruzada).
- **Caché de Lecturas Offline (`src/services/offline/`)**:
  - `readCache.ts`: clave vinculada a `{ server, tenant, account }` (nunca usa caché privada si no hay identidad válida).
  - `assets.ts` y `OfflineImage.tsx`: descarga y reemplazo atómico de imágenes para uso sin conexión.
  - `cartDraft.ts`: persistencia local del borrador de carrito.
  - `connectivity.ts` + `OfflineBanner.tsx` + `useOfflineRefresh.ts`: estado de red y refresco automático.
  - `sessionEvents.ts`: notificación global de sesión invalidada en `401`.

## 4. Hallazgos y Riesgos en Móvil

1. **URL de API hardcodeada** (`src/services/api.ts:17`): dificulta apuntar a entornos de desarrollo/staging sin editar código fuente.
2. **Tokens en `AsyncStorage` sin cifrado**: en dispositivos rooteados o con backup habilitado, `accessToken` queda en texto plano. Recomendación: migrar a almacenamiento seguro del sistema (`Keychain` / `Android Keystore`).
3. **Numeración desfasada de Casos de Uso**: usa `CU01–CU25` (esquema anterior a `CU01–CU33` de web/backend).
4. **Controlador de notificaciones push (`backend`) sin autenticación**: `notification.service.ts` consume endpoints que actualmente no exigen JWT.
5. **Versionado de `google-services.json` y `debug.keystore`**: verificar que el repositorio móvil no exponga llaves privadas de producción ni credenciales Firebase sensibles.
6. **Compatibilidad Windows en scripts**: `build:apk` e `install:apk` usan `.\gradlew.bat` (solo Windows); añadir variante Linux/macOS (`./gradlew`).
