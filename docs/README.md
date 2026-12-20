# Mapa Maestro de Documentación (`docs/`)

> Índice central de la auditoría técnica del proyecto (rama `livison`, sincronizada con `main` en `5bb5b73`).
> Usa este archivo para localizar exactamente qué documento abrir **sin tener que leer todos los archivos uno por uno**.

## 1. Índice de Documentos en `docs/`

| Archivo | Contenido principal | Cuándo abrirlo | Palabras clave |
|---|---|---|---|
| [`01-arquitectura-general.md`](./01-arquitectura-general.md) | Stack tecnológico exacto, tenants activos, flujo de aislamiento multi-tenant (`TenantMiddleware` → `AsyncLocalStorage` → `PrismaService Proxy`), estructura de carpetas, despliegue Azure y **tabla de discrepancias de numeración de Casos de Uso**. | Al entender cómo se conectan web, móvil, API y BDs, o al configurar entornos / despliegue. | `arquitectura`, `multi-tenant`, `stack`, `azure`, `docker`, `AsyncLocalStorage`, `CU` |
| [`02-funcionalidades-modulos.md`](./02-funcionalidades-modulos.md) | Inventario funcional módulo por módulo (`saas`, `users-security`, `catalog`, `branches-inventory`, `reservations`, `sales-billing`, `mobile-experience`, `reports-dashboard`, `notifications`), matriz de planes SaaS, capacidades offline e índice de documentos `PLAN_*.md` preexistentes. | Al verificar qué funcionalidades existen, qué cubre cada módulo o qué incluye cada plan SaaS. | `modulos`, `funcionalidades`, `planes`, `offline`, `vestidor`, `QBE`, `IA`, `ML`, `POS` |
| [`03-api-rutas-backend.md`](./03-api-rutas-backend.md) | Listado exhaustivo de los **40 controladores y 220 endpoints REST** reales del backend (método HTTP, ruta, prefijo `/api`, handler, guards efectivos y `@FunctionRequired`). Incluye alertas rápidas de seguridad por controlador. | Al consultar o consumir un endpoint, revisar permisos `@FunctionRequired` o detectar rutas públicas. | `API`, `endpoints`, `rutas`, `controllers`, `guards`, `FunctionRequired`, `REST` |
| [`04-frontend-web.md`](./04-frontend-web.md) | Todas las rutas de `frontend/src/App.tsx` (SaaS landing/admin, `/store/:tenant/*`, `/admin/*`, `/pos`), providers, interceptor Axios (`api.ts`), resolución de tenant (`tenant.ts`), `ProtectedRoute`, `SaasAdminLayout`, subsistemas PWA/AR/QBE y deuda técnica. | Al trabajar en páginas React, rutas, navegación, interceptores HTTP, POS offline o vestidor AR. | `frontend`, `react`, `rutas`, `ProtectedRoute`, `axios`, `PWA`, `IndexedDB`, `AR` |
| [`05-aplicacion-movil.md`](./05-aplicacion-movil.md) | Auditoría de `ecommerce-movil/` (React Native `0.86`, repo anidado ignorado en `.gitignore`), stack de pantallas, `RootStackParamList`, interceptor Axios, caché offline (`readCache`, `assets`, `cartDraft`) y hallazgos propios de móvil. | Al trabajar en la app Android/React Native, sincronización offline móvil o push notifications FCM. | `movil`, `react-native`, `android`, `AsyncStorage`, `readCache`, `FCM`, `Jest` |
| [`06-base-de-datos.md`](./06-base-de-datos.md) | Esquema completo de **44 modelos** en `schema.prisma` (agrupados por dominio), **4 tablas** en `offline-schema.sql`, **15 tablas** objetivo de `SaaS.sql` vs archivos JSON actuales en `backend/data/*.json`, scripts de migración y hallazgos de BD (IDs manuales, `venta.id_sucursal`). | Al diseñar consultas, migraciones, modelos Prisma, respaldos o revisar integridad referencial. | `prisma`, `postgresql`, `tablas`, `offline-schema`, `SaaS.sql`, `JSON`, `seed`, `migraciones` |
| [`07-auditoria-seguridad-calidad.md`](./07-auditoria-seguridad-calidad.md) | Hallazgos priorizados (**Crítico / Alto / Medio / Bajo / Fortalezas**) con archivo y línea exacta: IDOR cross-tenant, `notifications` sin auth, SSRF en `garment-image`, secreto JWT fallback, CORS, body limit, `$queryRawUnsafe`, deuda de `any` y `console.*`. | Antes de desplegar a producción, hacer code review, corregir vulnerabilidades o auditar calidad. | `seguridad`, `vulnerabilidades`, `SSRF`, `IDOR`, `JWT`, `CORS`, `SQL`, `RBAC`, `XSS` |
| [`08-ajustes-documentacion.md`](./08-ajustes-documentacion.md) | Checklist de cambios que son **exclusivamente de documentación** (PDFs `Grupo 27` / `Grupo20` y `README.md`): pasarelas reales, Gemini, alcance web sin escáner, aclaración de `CU03/CU06-CU09`, Stripe sin webhooks, URL real y planes ML. | Al corregir o pulir los informes PDF y el `README.md` sin tocar código. | `PDF`, `Grupo27`, `Grupo20`, `Libélula`, `PayPal`, `Stereum`, `Gemini`, `CU26`, `CU09` |
| [`09-redes-neuronales-ml.md`](./09-redes-neuronales-ml.md) | Arquitectura, modelos reales PyTorch (`DEMAND_MLP`, `CUSTOMER_AE + K-Means++`, `ANOMALY_AE`), persistencia `ml_model_run`, seguridad `X-ML-Service-Token`, endpoints y guía de despliegue Docker. | Al entrenar, auditar, desplegar o documentar el módulo de redes neuronales y ML. | `ML`, `PyTorch`, `MLP`, `Autoencoder`, `K-Means`, `anomalías`, `ml_model_run`, `ml-service` |
| [`diagramas/README.md`](./diagramas/README.md) | Estándar obligatorio de diagramación **UML 2.5+** basado en `uml-diagrams.org`, catálogo de los 14 tipos oficiales, reglas de notación y plantilla de código **XML para draw.io (`diagrams.net`)**. | **Siempre** antes de generar o revisar cualquier diagrama del proyecto. | `diagramas`, `UML 2.5`, `drawio`, `XML`, `secuencia`, `clases`, `casos de uso`, `despliegue` |

## 2. Reglas de Ingeniería Asociadas (`.agents/`)

| Archivo | Propósito |
|---|---|
| [`.agents/rules/front.md`](../.agents/rules/front.md) | Convenciones, patrones multi-tenant, seguridad y calidad para Frontend Web (y referencia Móvil). |
| [`.agents/rules/back.md`](../.agents/rules/back.md) | Convenciones NestJS, ESM, RBAC, aislamiento multi-tenant, validación y hardening de API. |
| [`.agents/rules/db.md`](../.agents/rules/db.md) | Estándares PostgreSQL, Prisma, convenciones de nombres, transacciones, offline y migración SaaS. |

> Nota: la carpeta `.agents/` figura actualmente en `.gitignore` (línea 25). Para compartir estas reglas con el resto del equipo en Git, retira `.agents/` de `.gitignore` si lo deseas.

## 3. Búsqueda Rápida por Necesidad

- **¿Qué endpoints existen para reservas, carrito o QBE?** → `03-api-rutas-backend.md` (buscar por nombre de módulo).
- **¿Qué riesgos de seguridad debemos arreglar primero?** → `07-auditoria-seguridad-calidad.md` (sección 1: Críticos `SEC-01` a `SEC-04`).
- **¿Cómo resuelve el sistema qué base de datos usar?** → `01-arquitectura-general.md` (sección 3) y `06-base-de-datos.md`.
- **¿Por qué los números `CU` no coinciden entre carpetas y documentos?** → `01-arquitectura-general.md` (sección 6).
- **¿Cómo debe generarse un diagrama nuevo del sistema?** → `diagramas/README.md` (UML 2.5+ → XML para draw.io).
- **¿Qué reglas debo seguir antes de programar una feature nueva?** → `.agents/rules/front.md`, `back.md` o `db.md`.

## 4. Documentos Preexistentes Fuera de `docs/`

En la raíz del repositorio y en `backend/Base de Datos/` existen documentos previos de planificación y operación:
- Raíz: `README.md`, `OFFLINE_OPERACION.md`, `PLAN_APLICACION_MOVIL.md`, `PLAN_MAESTRO_OFFLINE_WEB_MOVIL.md`, `PLAN_MEJORA_QBE_IA_GRAFICOS.md`, `PLAN_OFFLINE_PWA_CIERRE_CAJA.md`, `REGISTRO_SAAS_CONFIGURACION.md`, `REPORTES_VOZ_CONFIGURACION.md`.
- Base de Datos: `backend/Base de Datos/Casos_de_Uso_SaaS_Completo.md`, `backend/Base de Datos/Detalles_CU.md`, `backend/docs/migracion-apariencia.md`.
