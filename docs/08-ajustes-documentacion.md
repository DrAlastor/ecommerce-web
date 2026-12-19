# Ajustes Pendientes de Documentación (Separados por PDF)

> Este archivo registra **únicamente las correcciones e inconsistencias que deben actualizarse en los documentos** para que coincidan con la lógica real del sistema en la rama `livison` (y con el estado real verificado en Azure PostgreSQL y App Service).
> Las **dos documentaciones son distintas** y están separadas en sus propias secciones.

---

## Parte A — `Grupo 27 Primer Parcial.pdf` (E-commerce base / PUDS inicial)

Documento académico inicial (308 págs., 23 sep 2026) centrado en los módulos core de la tienda (`CU01–CU27`) y vestidor AR.

- [ ] **Corregir colisión de `CU26` dentro del mismo PDF:**
  - En la lista inicial de Casos de Uso (línea 2087 del texto extraído) dice: `CU26 Devolución de Productos`.
  - En sección 4.2 *Priorizar Casos de Uso* (línea 2200), wireframes (4097), diagramas (4855) y pruebas (8914) dice: `CU26 — Escanear Producto`.
  - **Acción:** eliminar `CU26 — Escanear Producto` (no existe en código y, en alcance **full web**, un escáner de cámara de productos no aplica) y dejar únicamente `Devolución de Productos` (que en el código web/backend corresponde a `CU28`).
- [ ] **Aclarar código de barras vs QR de pago:**
  - Mantener el **QR de pago** (real y funcional en checkout y POS).
  - Si se menciona código de barras en el comprobante de reserva (`ReservationReceiptModal.tsx`), aclarar que es solo un *identificador visual decorativo del código de reserva*, no un sistema de escaneo.
- [ ] **Actualizar pasarelas de pago (`Libélula` y `PayPal` → `Stripe`):**
  - En el texto se detallan **Libélula** y **PayPal**, pero el sistema real implementa **Stripe** (PaymentIntent y Checkout Session). Mover Libélula/PayPal a *marco teórico / alternativas evaluadas*.
- [ ] **Alinear modelo de tabla `VENTA` y reportes por sucursal:**
  - Confirmado en los SQL del PDF, en `schema.prisma` y en las 5 BDs de producción: **`VENTA` no tiene `id_sucursal`**.
  - Indicar explícitamente que las consultas y rankings de ventas por sucursal se resuelven mediante la asignación de empleado (`empleado_sucursal`), no mediante FK directa en `VENTA`.
- [ ] **Actualizar numeración y referencias de CUs hacia el código:**
  - El código web/backend usa numeración corrida (`CU01–CU33`) mientras `Grupo 27` usa `CU01–CU27` (por ejemplo: Vestidor Virtual es `CU25` en PDF y `CU33` en carpetas web/back; Devoluciones es `CU26` en PDF y `CU28` en código). Agregar una tabla de equivalencia.
- [ ] **Limpiar referencia a `venta.codigo_qr_svg` si aparece en el diccionario de datos:**
  - Esa columna solo existe físicamente en `dressly_db` y no es utilizada por el código.

---

## Parte B — `Grupo20.pdf` / `Doc SI2P2` (SaaS Multi-Tenant, Tenant Admin, BI/IA/ML y Offline)

Documento avanzado (183 págs., 11 nov 2026) que cubre la plataforma SaaS, aislamiento por tenant, reportes QBE/Voz/IA/ML y operación offline (`CU01–CU18`).

- [ ] **Aclarar arquitectura real de `CU03 — Aprovisionar Tenant`:**
  - No es una ventana manual separada del Super Admin; es un **proceso automático** (`provisionTenantDatabase` en `company.service.ts`) disparado al registrar una empresa desde `/`, que crea la BD física `<tenant>_db`, sincroniza `SaaS.empresa` / `tenant_database` / `suscripcion` y genera el usuario administrador inicial.
- [ ] **Aclarar `CU06 — Registrar Datos de Empresa` (estado real híbrido):**
  - El onboarding registra la empresa vía `POST /users-security/company/register`.
  - Hoy la BD `SaaS` **ya está activa** en Azure con `empresa`, `tenant_database`, `suscripcion`, `empresa_config` (`logo_url`, `qr_*`, cuotas), `historial_backups`, `historial_restauraciones` y `bitacora_auditoria`; solo se mantiene respaldo JSON transitorio en algunos servicios.
- [ ] **Aclarar `CU07 — Registrar Datos de Cliente`:**
  - En `Grupo20.pdf`, `CU07` corresponde al **cliente suscriptor SaaS** (empresa que contrata el plan y sus datos de facturación durante el onboarding), **no** a los clientes finales que compran ropa en cada tienda.
  - Indicar explícitamente que los clientes finales se guardan en PostgreSQL dentro de cada BD de tenant (`usuario` + `cliente`) vía `POST /auth/register`.
- [ ] **Aclarar `CU08 — Gestionar Usuario Admin Tenant`:**
  - Corresponde a la creación del **administrador principal inicial** durante el onboarding (`CU06` + `CU07`) y su administración posterior dentro del propio tenant (`/admin`, `CU04`/`CU06`). No requiere una ventana separada de usuarios dentro de Super Admin.
- [ ] **Ajustar redacción de `CU09 — Gestionar Módulos y Funciones`:**
  - Los módulos y funciones **no se crean ni borran desde la UI** porque están ligados al código fuente y a las semillas SQL.
  - Redactarlo como **consulta del árbol de módulos/funciones y asignación granular a roles (`Lectura` / `Edicion`)** — lo cual ya está implementado en `CU05 roles.controller.ts` (`getModulesTree` y `updatePermissions` sobre `rol_funcion`), respetando el plan (`plan-access.ts`).
- [ ] **Actualizar pasarela de pagos y validación de Stripe:**
  - Documentar **Stripe** (con validación síncrona en backend mediante `stripe.checkout.sessions.retrieve(sessionId)` exigiendo `payment_status === 'paid'`, **sin webhooks asíncronos** por ahora).
  - Decidir qué decir sobre **Stereum** (QR boliviano / cripto): hoy aparece en la UI web (`SaasLandingPage.tsx`, `CompanySettingsTab.tsx`, `POSPaymentModal.tsx`), pero **no** tiene claves cargadas en Azure App Service.
- [ ] **Actualizar motor de IA (`Ollama / Qwen3` → `Google Gemini` + respaldo local):**
  - Mantener **Ollama / Qwen3** como *propuesta local evaluada*.
  - Documentar la arquitectura real: **Google Gemini** (`GEMINI_API_KEY`) cuando la clave está configurada, y **respaldo heurístico / SQL local** en `reports-ai.service.ts` cuando no está configurada. Para Try-On fotográfico: cuota pública de Hugging Face (IDM-VTON) / Gemini opcional + vestidor AR Canvas 2D en navegador.
- [ ] **Alinear regla de `permite_ml_analytics` (sección 1.7.3):**
  - En la BD `SaaS.planes_suscripcion` de Azure y en el PDF dice *ML desde Corporativo*.
  - En `backend/data/saas_plans.json` (lo que aún lee `plan-access.ts`) está `true` en **todos** los planes.
  - **Pendiente de definir** junto con la revisión lógica de los 3 módulos ML (predicción de demanda, K-Means RFM y Monte Carlo).
- [ ] **Aclarar estado real de Offline Web vs Móvil (sección 1.6.2):**
  - **Web PWA POS offline** sí está completo: IndexedDB, apertura/cierre de caja, idempotencia (`payload_hash`, `pg_advisory_xact_lock`) y las 4 tablas `offline_*` **ya instaladas en las 5 BDs de producción** y modeladas en `schema.prisma`.
  - **Android/móvil offline** sigue usando `AsyncStorage` (caché de lectura, imágenes y borrador de carrito); `SQLite` y cola transaccional de ventas/reservas siguen como *alcance pendiente*.
- [ ] **Actualizar sección de Seguridad y Arquitectura Física (capítulo 4):**
  - Registrar las mejoras reales aplicadas:
    - Dominio oficial: `https://fashion-store.website` (y `www.fashion-store.website`, SWA `proud-field-01d6da510.1.azurestaticapps.net`).
    - API: `https://dressly-api-gjajasdeb8b0ethf.chilecentral-01.azurewebsites.net`.
    - PostgreSQL 16 (`fashionstore-postgres`), **5 tenants activos** (`dressly`, `urbanly`, `aura-sport`, `auronhouse`, `madkat`).
    - Allowlist CORS (`CORS_ORIGINS`), `FRONTEND_URL`, `APPEARANCE_STORAGE=postgres`, `SAAS_JWT_SECRET` separado de `JWT_SECRET`, cabeceras defensivas, rate limiting, `FunctionGuard` en POS/devoluciones, anti-SSRF en vestidor AR, checksum SHA-256 en backups, firewall de PostgreSQL sin regla abierta `0.0.0.0–255.255.255.255` y `saas_master_users.json` fuera de Git.
- [ ] **Documentar `empresa_config` y `saas_tenant_appearance`:**
  - Añadir al modelo físico del capítulo 4 las 2 tablas nuevas creadas en producción: `SaaS.empresa_config` (logos, datos `qr_*`, cuotas `max_quota_mb`/`max_connections`) y `dressly_db.saas_tenant_appearance`.

---

## Parte C — Documentación Interna del Repositorio (`README.md` y `.md` en raíz)

- [ ] **Alinear `README.md` con `Grupo20.pdf` y `docs/`:** ya se actualizaron las URLs oficiales en `README.md`, pero su sección de módulos sigue describiendo solo `CU01–CU27` (sin reflejar SaaS multi-tenant, BI/QBE/Voz/ML ni Offline POS).
- [ ] **Mantener tabla maestra de equivalencia de CUs:** consolidar en un anexo único la correspondencia entre `Grupo 27`, `Grupo20`, `Casos_de_Uso_SaaS_Completo.md`, `Detalles_CU.md`, web/backend (`CU01–CU33`) y móvil (`CU01–CU25`).
- [ ] **Higiene de archivos académicos:** decidir si `Grupo 27 Primer Parcial.pdf`, `Grupo20.pdf` y `Doc SI2P2final.docx` se agregan a `.gitignore` para no ensuciar `git status`.

---

## Parte D — Lo que falta para tener BD y Backend al 100%

*(Revisión técnica verificada sobre `backend/src` en `livison`)*

1. **Eliminar lecturas residuales de `backend/data/*.json` (alta prioridad):**
   - `plan-access.ts`: hoy lee `saas_plans.json`, `tenants_company.json` y `tenants_saas_meta.json`. Conviene leer desde `SaaS.planes_suscripcion` + `SaaS.suscripcion` (con caché en memoria de TTL corto).
   - `saas-dashboard.service.ts`: sigue leyendo `tenants_company.json` y `tenants_saas_meta.json` (conectarlo a `SaasDbService.listCompanies()`).
   - `saas-monitoring.service.ts`: `updateTenantQuota()` ya persiste en `SaaS.empresa_config`, pero `getOverview()` aún lee el JSON local de cuotas como origen principal.
   - `company.service.ts`: `getCompanyInfo()` y `listAllCompanies()` aún leen de `tenants_company.json` (conectar lectura a `SaasDbService.listCompanies()`).
   - `appearance.service.ts`: limpiar referencia residual al JSON ahora que `APPEARANCE_STORAGE=postgres` está activo.
   - `notifications.service.ts`: persiste tokens FCM en `device-tokens.json` (efímero en App Service). Mover a una tabla PostgreSQL (`device_token`).
   - `backup.service.ts`: `backups_manifest.json` aún se guarda en disco. Mover metadata de backups de tenant a PostgreSQL o Azure Blob index.
   - Una vez hechos estos puntos, **quitar `data/` del `backend.zip` en `.github/workflows/deploy-backend.yml`**.
2. **Limpiar los últimos `$queryRawUnsafe` / `$executeRawUnsafe`:**
   - `saas-monitoring.service.ts:380`: `SELECT 1 as ping` → cambiar a `$queryRaw`.
   - `reports-ai.service.ts:765`: pasar a `$queryRaw` (o `Prisma.sql`).
   - `offline.controller.ts` (`LOCK TABLE` / `SAVEPOINT`): se podrán eliminar cuando las tablas core usen `@default(autoincrement())`.
   - `backup.service.ts` (`SET session_replication_role = 'replica'`): eliminar cuando el restore inserte en orden topológico estricto incluyendo auto-referencias (`categoria`).
3. **Reemplazar los últimos 6 `console.*` en backend por `Logger`:**
   - `reservations.service.ts:614`, `digital-purchase.service.ts:80,179`, `presential-sale.service.ts:736`, `saas-checkout.controller.ts:157,174`.
4. **Decisión de esquema pendiente:**
   - Definir si `venta.codigo_qr_svg` (solo en `dressly_db`, sin uso en código) se elimina.
   - Mantener/borrar la regla temporal de firewall `Dev_Livi_20261218` (`192.223.106.88`) cuando ya no se necesite acceso directo desde esta PC.
5. **Seguridad y resiliencia pendientes para después:**
   - Revisar y refactorizar lógica de **ML** (`predictions`, `rfm-clusters`, `scenarios`) y política `permite_ml_analytics`.
   - Cargar `GEMINI_API_KEY` (y definir `HF_TOKEN` / `STEREUM_*`) cuando Livi los entregue.
   - Webhooks de Stripe (pospuesto).
   - `SEC-12` (cookies `HttpOnly` en lugar de `localStorage` cuando se refactorice frontend).
