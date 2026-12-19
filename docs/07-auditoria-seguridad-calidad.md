# Auditoría de Seguridad y Calidad de Código

> Revisión estática y arquitectónica ejecutada sobre la rama `livison` (commit `5bb5b73`).
> Clasificación por severidad: **Crítico** | **Alto** | **Medio** | **Bajo** | **Fortaleza verificada**.

## 1. Hallazgos Críticos (corregidos en `livison`)

| ID | Hallazgo | Ubicación exacta | Estado | Acción aplicada |
|---|---|---|---|---|
| **SEC-01** | **IDOR Cross-Tenant en gestión de empresas** | `company.controller.ts:41-73`, `company.service.ts:331-370` | **CORREGIDO** | `GET /company/all` restringido a `SaasSuperAdminGuard` (vía `forwardRef`). `GET`/`PUT /company` derivan el tenant exclusivamente de `getTenantId()` y lanzan `ForbiddenException` ante discrepancias con `?tenant=` o `dto.codigo_empresa`. Se deshabilitó el auto-aprovisionamiento desde `PUT /company`. |
| **SEC-02** | **Endpoints de Notificaciones Push sin autenticación** | `notifications.controller.ts`, `notifications.service.ts`, `notifications.module.ts`, `dto/notifications.dto.ts` | **CORREGIDO** | `POST /notifications/device-token` exige `JwtAuthGuard` y toma `id_usuario` / `tenant` desde el token/contexto. `GET /notifications/device-tokens` y `POST /notifications/test-push` exigen `SaasSuperAdminGuard`. Se añadieron DTOs con `class-validator` y se eliminó el fallback de `sendPushToUser` que reenviaba notificaciones privadas a todos los dispositivos registrados. |
| **SEC-03** | **SSRF (Server-Side Request Forgery) en proxy y Try-On AR** | `virtual-fitting.service.ts`, `safe-image-fetch.ts` | **CORREGIDO** | Se creó `safeFetchGarmentImage` con allowlist de hosts (`fashionstorestorages.blob.core.windows.net`, `images.unsplash.com`, `cdn.fashionstore.bo` + `GARMENT_IMAGE_ALLOWED_HOSTS`), bloqueo DNS de IPs privadas/loopback/link-local/metadata/IPv6 reservadas, validación manual de hasta 3 redirecciones, rechazo de `image/svg+xml` / no-imágenes, límite de 10 MB y eliminación de `Access-Control-Allow-Origin: *`. Aplicado en `streamGarmentImage` y `resolveImageToInlineData`. |
| **SEC-04** | **Secreto JWT fallback hardcodeado y bypass de clave SaaS** | `saas.module.ts:37`, `saas-auth.service.ts` | **CORREGIDO** | Se eliminó el fallback hardcodeado (`SAAS_JWT_SECRET \|\| getOrThrow('JWT_SECRET')`), el bypass `Admin123*`, los hashes `defaultMasterUsers` y el respaldo `saas_master_users.json`. Ahora autentica exclusivamente contra `SaaS.usuario_master` vía `SaasDbService` (*fail-closed*) y exige `rolGlobal === 'SUPER_ADMIN'` e `isSuperAdmin === true`. |

## 2. Hallazgos Altos

| ID | Hallazgo | Ubicación exacta | Estado | Acción aplicada / pendiente |
|---|---|---|---|---|
| **SEC-05** | **CORS permisivo con credenciales** | `backend/src/main.ts`, `backend/src/common/security/http-hardening.ts` | **CORREGIDO** | Allowlist explícita vía `CORS_ORIGINS` y `FRONTEND_URL` (`localhost`/`127.0.0.1` permitido solo fuera de producción; peticiones nativas sin `Origin` permitidas). |
| **SEC-06** | **Límite global de body de 50 MB y ausencia de cabeceras / rate limiting** | `backend/src/main.ts`, `backend/src/common/security/http-hardening.ts` | **CORREGIDO** | `x-powered-by` deshabilitado, cabeceras defensivas HTTP añadidas (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`), límite global reducido a `2mb` (`50mb` solo en `/users-security/backups/restore-upload`, `10mb` en `try-on-photo`) y rate limiting en login, password reset, registro de empresa, checkout SaaS y Try-On IA. |
| **SEC-07** | **Archivos de backup y usuarios master versionados en Git** | `.gitignore`, `backend/backups/*`, `backend/data/backups/*`, `backend/data/saas_master_users.json` | **CORREGIDO** | Backups y `saas_master_users.json` añadidos a `.gitignore` y desvinculados del índice Git (`git rm --cached`, conservados en disco). Los usuarios master viven en `SaaS.usuario_master` en PostgreSQL. *(Recomendado: rotar credenciales/limpiar historial si el repo fue público.)* |
| **SEC-08** | **`SET session_replication_role = 'replica'`, integridad y sobrescritura global en restore** | `backup.service.ts:450-575` | **MITIGADO** | Se añadió validación estricta de tablas contra `ORDERED_MODELS`, verificación de **checksum SHA-256** (`metadata.checksum_sha256`), y corrección de sobrescritura global de `tenants_company.json`. *(Se mantiene `session_replication_role` hasta garantizar orden topológico completo en restores heredados.)* |

## 3. Hallazgos Medios

| ID | Hallazgo | Estado | Acción aplicada / pendiente |
|---|---|---|---|
| **SEC-09** | **Uso de `$queryRawUnsafe` / `$executeRawUnsafe`** | **MITIGADO** | `appearance-storage.service.ts`, **`saas-monitoring.service.ts`** (todas las consultas incluyendo `pingTenant`) y **`reports-ai.service.ts`** (migrado a `Prisma.sql` + `$queryRaw`) ya no usan `*Unsafe`. Solo quedan `offline.controller.ts` (`LOCK TABLE`/`SAVEPOINT` por IDs manuales) y `backup.service.ts` (`session_replication_role`). |
| **SEC-10** | **Discrepancia de columna `venta.id_sucursal`** | **CORREGIDO** | Confirmado en vivo en las 5 BDs de producción (`dressly_db`, `urbanly_db`, `aura_sport_db`, `auronhouse_db`, `madkat_db`): `venta` **no** tiene `id_sucursal`. Se corrigió `reports-ai.service.ts` para resolver sucursal mediante `empleado_sucursal` con `LEFT JOIN LATERAL ... LIMIT 1` (misma convención que `qbe.service.ts`). Validado contra `dressly_db` real y Vitest. |
| **SEC-11** | **Inconsistencia en autorización RBAC (`FunctionGuard`) e IDOR en facturas/devoluciones** | **CORREGIDO** | `FunctionGuard` + `@FunctionRequired` añadidos en `CU27` (`presential-sale.controller.ts` y `offline.controller.ts`) y `CU28` (`returns.controller.ts`). Además se añadió `assertStaff()` en `ReturnsService` (`getAllReturns`, `lookupSaleForReturn`, `updateReturnStatus`) y validación de pertenencia/staff en `PaymentBillingService.getInvoice` (`CU26`). |
| **SEC-12** | **Tokens JWT en `localStorage` (Web) y `AsyncStorage` (Móvil)** | **PENDIENTE (Arquitectura)** | Requiere migración coordinada backend + web + móvil hacia cookies `HttpOnly; Secure; SameSite` (web) y `Keychain`/`Keystore` (móvil). |
| **SEC-13** | **Exposición menor en `GET /db-check`** | **CORREGIDO** | `app.controller.ts` mantiene el ping ligero a BD y ahora devuelve únicamente `{ status: 'ok' }`, sin revelar motor, tabla ni conteo. |
| **SEC-14** | **Abuso de payload/cuota en `POST /virtual-fitting/try-on-photo`** | **CORREGIDO (Parcial)** | Se añadió límite de `10mb` en body, `@MaxLength(6_000_000)` en `TryOnPhotoDto` y rate limit de `15 req/min` por IP. Evaluar añadir autenticación/CAPTCHA si aumenta el uso público. |
| **SEC-15** | **Firewall público `0.0.0.0–255.255.255.255` en `fashionstore-postgres`** | **CORREGIDO** | Se eliminó la regla `IP_Publica` y se conservaron únicamente `AllowAllAzureServices`, la IP de desarrollo existente y `Dev_Livi_20261218` (`192.223.106.88`). |

## 4. Hallazgos de Calidad y Mantenibilidad (Bajos / Técnicos)

- **Tipado `any` extendido**: **700 ocurrencias en 192 archivos** (`backend/src`, `frontend/src`, `ecommerce-movil/src`).
- **Trazas `console.*`**: **136 ocurrencias en 65 archivos** (usar `Logger` de NestJS en backend y eliminar logs de depuración en producción).
- **Credenciales por entorno en móvil**: `API_BASE_URL` está hardcodeado a Azure en `ecommerce-movil/src/services/api.ts:17`.
- **`.agents/` ignorado en Git**: `.gitignore:25` excluye `.agents/`. Decidir si las reglas del equipo deben versionarse (eliminando esa línea) o mantenerse locales.
- **Archivo binario sin seguimiento**: `Doc SI2P2final.docx` (~15 MB) permanece sin seguimiento en raíz; evitar commitear binarios grandes a Git.
- **Desfase de numeración de Casos de Uso**: 4 esquemas distintos (ver `docs/01-arquitectura-general.md#6`).

## 5. Fortalezas de Seguridad Verificadas

- `ValidationPipe` global en `backend/src/main.ts` con `whitelist: true`, `forbidNonWhitelisted: true` y `transform: true`.
- `JwtStrategy` (`jwt.strategy.ts`) exige `JWT_SECRET` mediante `getOrThrow`, valida `payload.tenant === getTenantId()` y re-verifica en BD que el usuario esté `activo` y mantenga `email` e `id_rol`.
- `SaasSuperAdminGuard` valida estrictamente `rolGlobal === 'SUPER_ADMIN'`.
- `auth.module.ts` exige `JWT_SECRET` mediante `getOrThrow`.
- `loginDestination()` en `frontend/src/services/api/tenant.ts` previene *open redirects* y saltos entre tenants.
- `offline.controller.ts` utiliza `payload_hash`, `pg_advisory_xact_lock`, `FOR UPDATE` y tabla de auditoría `offline_resolution`.
- **0 ocurrencias** detectadas de `dangerouslySetInnerHTML`, `.innerHTML =`, `eval()` o `new Function()`.
- Uso de `bcrypt` v6 para hashing de contraseñas.
- Validación de capacidades por plan SaaS (`plan-access.ts`) integrada en `FunctionGuard`.
