# Arquitectura General del Sistema

> Auditoría técnica sobre la rama `livison` (sincronizada con `main` en el commit `5bb5b73`).

## 1. Visión General

Plataforma **SaaS Multi-Tenant de E-commerce y Punto de Venta (POS) con Soporte Offline, Vestidor Virtual AR/IA y Analítica Gerencial**. El sistema opera bajo un modelo de **aislamiento físico de base de datos por inquilino (database-per-tenant)** sobre PostgreSQL, complementado con una capa administrativa global de Super Administrador SaaS (actualmente respaldada por archivos JSON en `backend/data/` y un esquema SQL objetivo en `backend/Base de Datos/SaaS.sql`).

### Tenants Activos Detectados
| Identificador (`tenantKey`) | Alias aceptados | Base de datos física |
|---|---|---|
| `dressly` | `fashionstore` (frontend) | `dressly_db` (por defecto) |
| `urbanly` | `subversive`, `subversive-urban` | `urbanly_db` |
| `aura-sport` | `aura` | `aura_sport_db` |
| `auronhouse` | — (dinámico SaaS) | `auronhouse_db` |
| Nuevas empresas SaaS | — (slug sanitizado `[a-z0-9_]`) | `<slug>_db` |

## 2. Stack Tecnológico Real (según `package.json`)

| Capa | Tecnología / Librerías principales | Versión clave |
|---|---|---|
| **Backend API** | NestJS (`common`, `core`, `config`, `jwt`, `passport`, `platform-express`) | `^12.0.1` |
| **ORM / BD** | Prisma (`prisma`, `@prisma/client`, `@prisma/adapter-pg`) + `pg` | `^7.10.0` / `^8.23.0` |
| **Lenguaje / Test Back** | TypeScript `^6.0.2`, ESM (`"type": "module"`), Vitest `^4.1.2`, Oxlint `^1.58.0` | Node `24` types |
| **Seguridad Back** | `bcrypt` `^6.0.0`, `passport-jwt` `^4.0.1`, `class-validator` `^0.15.1`, `class-transformer` `^0.5.1` | — |
| **Integraciones Back** | `stripe` `^22.6.2`, `firebase-admin` `^14.5.0`, `@azure/storage-blob` `^12.34.0`, `resend` `^6.28.0`, `nodemailer` `^10.0.9`, `pdfkit` `^0.20.2`, `exceljs` `^4.4.0` | Stereum QR vía HTTP |
| **Frontend Web** | React `^19.2.8`, Vite `^8.2.2`, React Router DOM `^7.18.3`, Axios `^1.20.0`, `lucide-react` | TypeScript `~6.0.2` |
| **AR / 3D / Utilidades Web** | `three` `^0.186.0`, `@mediapipe/tasks-vision` `^1.0.1`, `qrcode` `^1.5.4`, PWA + IndexedDB | — |
| **App Móvil** | React Native `0.86.0`, React `19.2.3`, React Navigation `^7`, `@react-native-firebase/messaging`, `@react-native-community/netinfo`, `react-native-reanimated` `^4.6.0` | TypeScript `^5.8.3`, Jest `^29.6.3` |
| **Infra Local** | Docker Compose (`postgres:16-alpine`, puerto host `5433 -> 5432`) | Inicializa `Dressly_DB.sql` |

## 3. Flujo de Aislamiento Multi-Tenant

```mermaid
flowchart LR
  C["Cliente Web / Movil"] -->|"Header x-tenant-id / ?tenant / /store/:tenant"| M["TenantMiddleware"]
  M --> ALS["AsyncLocalStorage (tenantStorage)"]
  ALS --> G["JwtStrategy / FunctionGuard / PlanAccess"]
  ALS --> P["PrismaService (Proxy transparente)"]
  P --> DB1[("dressly_db")]
  P --> DB2[("urbanly_db")]
  P --> DB3[("aura_sport_db")]
  P --> DBN[("<tenant>_db")]
  G --> J["backend/data/saas_plans.json + tenants_saas_meta.json"]
```

1. **Resolución en Frontend (`frontend/src/services/api/tenant.ts`)**: prioridad URL (`/store/:tenant`, `/urbanly`, etc.) → `?tenant=` → `localStorage.tenantKey` → `'dressly'`. El interceptor Axios (`api.ts`) envía `x-tenant-id` en cada petición.
2. **Resolución en Backend (`backend/src/common/tenant/tenant.middleware.ts`)**: prioridad header `x-tenant-id` → query `?tenant` → segmento URL (`/store|public|tenant/:slug`) → `'dressly'`. Responde siempre con header `x-resolved-tenant` y envuelve el ciclo en `AsyncLocalStorage`.
3. **Validación JWT (`JwtStrategy`)**: verifica que `payload.tenant === getTenantId()` y que el usuario siga `activo`, con el mismo `email` e `id_rol` en la BD del tenant.
4. **Enrutamiento Prisma (`backend/src/prisma/prisma.service.ts`)**: `PrismaService` retorna un `Proxy` que redirige cada acceso de modelo al `PrismaClient` correspondiente en el mapa `clients`.
5. **Control de Planes SaaS (`backend/src/common/tenant/plan-access.ts`)**: `FunctionGuard` consulta el plan efectivo del tenant (`tenants_saas_meta.json` con fallback a `tenants_company.json` y `saas_plans.json`) para habilitar/bloquear funciones de IA y ML.

## 4. Estructura del Repositorio

```text
examen2/
├── backend/
│   ├── Base de Datos/        # Scripts SQL de referencia (Dressly, Urbanly, Aura, SaaS) y docs de CU
│   ├── data/                 # Persistencia JSON actual de SaaS, planes, cuotas, apariencia y backups
│   ├── prisma/               # schema.prisma (44 modelos tenant) y offline-schema.sql (4 tablas POS)
│   ├── scripts/              # migrate-offline.mjs, migrate-appearance.mjs, seed-3months-population.js
│   ├── src/
│   │   ├── common/tenant/    # tenant-context, tenant.middleware, plan-access + tests
│   │   ├── prisma/           # PrismaService multi-tenant (Proxy + AsyncLocalStorage)
│   │   └── modules/          # 9 módulos de dominio (ver docs/02-funcionalidades-modulos.md)
│   └── test/                 # E2E y utilidades de test offline con PostgreSQL
├── frontend/
│   ├── public/               # Logos, modelos .glb, manifest.webmanifest, staticwebapp.config.json
│   └── src/
│       ├── modules/          # 8 módulos alineados a casos de uso web
│       ├── pages/            # HomePage, SaasLandingPage, SaasLoginPage, SaasPaymentReturnPage, admin/
│       ├── services/api/     # api.ts (Axios + interceptores) y tenant.ts
│       ├── services/offline/ # PWA / POS offline (IndexedDB, syncEngine, autoPreparation, UI)
│       └── shared/           # AdminLayout, SaasAdminLayout, ConfirmModal, printReceipt
├── ecommerce-movil/          # Repo móvil React Native anidado (excluido por .gitignore)
├── docs/                     # Auditoría y documentación consolidada (esta carpeta)
│   └── diagramas/            # Estándar UML 2.5+ y reglas XML para draw.io
├── .agents/                  # Reglas de ingeniería (rules/) y skills (skills/) — ignorado en .gitignore
├── docker-compose.yml        # PostgreSQL 16 local (puerto 5433)
└── PLAN_*.md / *_CONFIGURACION.md / OFFLINE_OPERACION.md  # Documentos operativos preexistentes
```

## 5. Despliegue Detectado

- **Backend**: Microsoft Azure App Service / Container (`backend/Dockerfile`, puerto `process.env.PORT ?? 3000`, `0.0.0.0`). La app móvil apunta directamente a `https://dressly-api-gjajasdeb8b0ethf.chilecentral-01.azurewebsites.net`.
- **Frontend**: Azure Static Web Apps — dominio oficial `https://fashion-store.website` (y `https://www.fashion-store.website`), host por defecto `https://proud-field-01d6da510.1.azurestaticapps.net` (workflow `azure-static-web-apps-proud-field-01d6da510.yml`). Nota: en `README.md` y en el cliente móvil figura la URL antigua `proud-pond-01d50030f.6.azurestaticapps.net`; conviene alinear ambas referencias.
- **Base de datos**: Azure Database for PostgreSQL Flexible Server (`sslmode=require` en `backend/.env.example`) y Docker local para desarrollo.
- **Almacenamiento / Servicios externos**: Azure Storage Blob, Stripe, Stereum (QR/cripto Bolivia), Resend / Nodemailer, Firebase Admin (FCM) y Google Gemini (reportes IA / Try-On fotográfico).

## 6. Discrepancia de Numeración de Casos de Uso (Importante)

Durante la auditoría se detectaron **cuatro numeraciones distintas** de Casos de Uso coexistiendo en el proyecto:

| Fuente | Rango | Ejemplo ("Vestidor Virtual" / "Reportes QBE") |
|---|---|---|
| `backend/src/modules/` y `frontend/src/modules/` | `CU01–CU33` (+ SaaS `CU02/04/05`) | Vestidor = `CU33` / Dashboard-QBE-IA = `CU29–CU33` |
| Comentarios JSDoc internos en `backend/src` | Numeración antigua | Vestidor comenta `CU25`, `function.guard.ts` contempla alias `CU27–CU32` |
| `ecommerce-movil/src/modules/` | `CU01–CU25` | Vestidor = `CU25`, Catálogo = `CU08`, Reservas = `CU17/18` |
| `backend/Base de Datos/Casos_de_Uso_SaaS_Completo.md` | `CU01–CU46` | SaaS = `CU01–CU09`, Vestidor = `CU39`, Reportes = `CU40–CU43`, Offline = `CU44–CU46` |
| `backend/Base de Datos/Detalles_CU.md` | `CU01–CU18` | Empresas/Apariencia/Backups = `CU10–CU12`, QBE/Voz = `CU14–CU15`, Offline = `CU16–CU18` |

> Recomendación: tomar la numeración de las carpetas de `backend/src/modules/` y `frontend/src/modules/` como fuente de verdad técnica hasta que se normalice el documento académico.
