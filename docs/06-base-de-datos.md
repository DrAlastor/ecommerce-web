# Auditoría de Base de Datos (PostgreSQL & Prisma)

> Basada en `backend/prisma/schema.prisma`, `backend/prisma/offline-schema.sql`, `backend/Base de Datos/*.sql` y `backend/data/*.json`.

## 1. Arquitectura de Datos Actual

El sistema combina **tres mecanismos de persistencia**:

| Capa | Ubicación | Tablas / Archivos | Uso real |
|---|---|---|---|
| **BD por Tenant (Core)** | `backend/prisma/schema.prisma` + `Dressly_DB.sql`, `Urbanly_DB.sql`, `Aura_Athletics_DB.sql` | **44 modelos / tablas** idénticas por tenant | Catálogo, inventario, usuarios, roles, reservas, ventas, pagos, devoluciones, bitácora |
| **BD por Tenant (Offline POS)** | `backend/prisma/offline-schema.sql` | **4 tablas adicionales** | Sesiones de caja, preparaciones de catálogo, operaciones idempotentes y resoluciones |
| **Capa SaaS Global** | Objetivo: `backend/Base de Datos/SaaS.sql` (15 tablas) / Actual: `backend/data/*.json` | **15 tablas SQL** vs **8 archivos JSON** | Planes, empresas, usuarios master, cuotas, apariencia, metadatos SaaS y backups |

> Discrepancia clave: `SaaS.sql` define 15 tablas relacionales (`EMPRESA`, `TENANT_DATABASE`, `PLANES_SUSCRIPCION`, `SUSCRIPCION`, `USUARIO_MASTER`, etc.), pero el backend actual gestiona gran parte del estado SaaS con archivos JSON locales en `backend/data/`.

## 2. Modelos de Tenant en `backend/prisma/schema.prisma` (44 modelos)

### 2.1 Seguridad, Usuarios y Auditoría (8)
- `usuario` (`id_usuario` PK, `email` UK, `password_hash`, `estado`, `id_rol` FK)
- `rol` (`id_rol` PK, `nombre` UK, `permiso`)
- `modulo` (`id_modulo` PK, `nombre` UK)
- `funcion` (`id_funcion` PK, UK `[id_modulo, nombre]`)
- `rol_funcion` (PK compuesta `[id_rol, id_funcion]`, `descripcion` indica nivel Lectura/Edición)
- `cliente` (`id_cliente` PK/FK → `usuario`, `ci` UK, `puntos_fidelidad`)
- `empleado` (`id_empleado` PK/FK → `usuario`, `codigo_empleado` UK, `ci` UK)
- `bitacora` (`id_bitacora` PK, `accion`, `fecha_hora`, `entidad_afectada`, `ip` `Inet`, `id_usuario` FK)
- `token_recuperacion` (`id_token_recuperacion` PK, `token_hash` UK, `fecha_expiracion`, `usado`, `id_usuario` FK)

*(9 tablas en total contando `token_recuperacion`)*

### 2.2 Organización y Sucursales (4)
- `ciudad` (`id_ciudad` PK, UK `[nombre, pais]`)
- `sucursal` (`id_sucursal` PK, `hora_apertura`/`hora_cierre` `Time(6)`, `estado`, `id_ciudad` FK)
- `empleado_sucursal` (PK compuesta `[id_empleado, id_sucursal]`)
- `direccion` (`id_direccion` PK, `es_predeterminada`, `id_cliente` FK, `id_ciudad` FK)

### 2.3 Catálogo, Variantes y Promociones (11)
- `categoria` (jerárquica auto-referenciada vía `id_categoria_padre`)
- `temporada`, `coleccion` (`id_temporada` FK opcional)
- `producto` (`precio_base` `Decimal(12,2)`, `genero`, `estado`, `id_categoria` FK, `id_coleccion` FK)
- `talla` (`codigo` UK), `color` (`codigo_hex` `VarChar(7)`)
- `producto_variante` (`sku` UK, UK `[id_producto, id_talla, id_color]`, `precio_adicional` `Decimal(12,2)`, `modelo_3d_url`, `imagen_url`)
- `imagen_producto` (`es_principal`, `orden`, `onDelete: Cascade`)
- `guia_talla` (UK `[id_categoria, parte_cuerpo, talla_etiqueta]`, `min_cm`/`max_cm` `Decimal(6,2)`)
- `promocion` (`limite_usos`, `usos_actuales`, `tipo_descuento`, `valor_descuento`)
- `promocion_producto` (PK compuesta `[id_promocion, id_producto]`)

### 2.4 Proveedores, Compras e Inventario (5)
- `proveedor` (`nit` UK, `razon_social`)
- `proveedor_producto` (PK compuesta `[id_proveedor, id_producto]`, `costo_referencia`)
- `orden_compra` (`estado`, `id_proveedor` FK, `id_sucursal` FK)
- `detalle_orden_compra` (`cantidad`, `costo_unitario`, `id_orden_compra`, `id_producto_variante`, `id_temporada`)
- `inventario_sucursal` (UK `[id_sucursal, id_producto_variante]`, `stock_disponible`, `stock_reservado`, `stock_minimo`)
- `movimiento_inventario` (`tipo_movimiento`, `cantidad`, `fecha`, `motivo`, `id_producto_variante`, `id_sucursal`, `id_empleado`)

*(6 tablas en total)*

### 2.5 Experiencia de Cliente, IA y Reservas (6)
- `lista_deseos` (`id_cliente` UK), `item_listas_deseos` (UK `[id_lista_deseos, id_producto_variante]`)
- `carrito` (`id_cliente` UK, `sesion_id` UK), `item_carrito` (UK `[id_carrito, id_producto_variante]`, `precio` `Decimal(12,2)`)
- `resena` (`puntuacion` `SmallInt`, `compra_verificada`)
- `cliente_interaccion_ia` (`tipo_interaccion`, `fecha`, `id_cliente`, `id_producto`)
- `reserva` (`codigo` UK, `estado`, `id_cliente`, `id_sucursal`), `detalle_reserva` (UK `[id_reserva, id_producto_variante]`)

*(8 tablas en total)*

### 2.6 Ventas, Pagos, Envíos y Devoluciones (6)
- `venta` (`codigo_factura` UK, `tipo_venta`, `subtotal`, `descuento`, `total` columna generada `subtotal - descuento`, `estado`, `id_cliente`, `id_empleado`)
- `detalle_venta` (UK `[id_detalle_venta, id_venta]`, `subtotal` columna generada `cantidad * precio_unitario`)
- `pago` (`metodo_pago`, `importe` `Decimal(14,2)`, `transaccion_externa`, `estado`, `id_venta`)
- `envio` (`transportista`, `numero_guia`, `estado`, `id_venta`, `id_direccion`)
- `devolucion` (UK `[id_devolucion, id_venta]`, `motivo`, `estado`)
- `detalle_devolucion` (UK `[id_devolucion, id_detalle_venta]`, FKs compuestas a `devolucion` y `detalle_venta` asegurando integridad dentro de la misma venta)

*Conteo verificado: 9 + 4 + 11 + 6 + 8 + 6 = **44 modelos**.*

## 3. Esquema Offline POS (`backend/prisma/offline-schema.sql`)

| Tabla | Propósito | Restricciones destacadas |
|---|---|---|
| `offline_cash_session` | Apertura y cierre/arqueo de caja por sucursal | PK `uuid`, `CHECK (initial_minor >= 0)`, `CHECK (counted_minor >= 0)`, índice único parcial `offline_cash_one_open_branch` (`WHERE closed_at IS NULL`) |
| `offline_preparation` | Snapshot de catálogo preparado con expiración para operar offline | PK `uuid`, FK a `usuario`, `sucursal` y `offline_cash_session`, `catalog jsonb` |
| `offline_operation` | Operaciones sincronizadas con garantía de idempotencia | PK `uuid`, `payload_hash varchar(64)`, `response jsonb`, índice `(user_id, created_at)` |
| `offline_resolution` | Auditoría de resoluciones administrativas sobre incidentes `REVIEW` | PK `uuid`, guarda `before_response` y `after_response` en `jsonb` |

> Nota: estas 4 tablas se aplican mediante `backend/scripts/migrate-offline.mjs` y **no están modeladas en `schema.prisma`**; las operaciones se ejecutan con SQL crudo (`$queryRaw` / `$executeRaw`).

## 4. Esquema Objetivo SaaS (`backend/Base de Datos/SaaS.sql`, 15 tablas)

`MONEDA`, `PAIS`, `PLANES_SUSCRIPCION`, `MODULOS_SAAS`, `FUNCIONES_SAAS`, `PLAN_FUNCIONES`, `EMPRESA`, `TENANT_DATABASE`, `SUSCRIPCION`, `PAGO`, `USUARIO_MASTER`, `HISTORIAL_BACKUPS`, `HISTORIAL_RESTAURACIONES`, `POLITICA_BACKUP_TENANT`, `BITACORA_AUDITORIA`.

## 5. Scripts y Herramientas de BD

- `backend/Base de Datos/Crear_Usuario_IA.sql`: crea usuario de solo lectura (`ai_readonly`) para consultas analíticas IA.
- `backend/scripts/migrate-offline.mjs`: despliega `offline-schema.sql` por cada base de datos tenant.
- `backend/scripts/migrate-appearance.mjs` y `export-appearance.mjs`: migración/exportación de apariencia.
- `backend/scripts/seed-3months-population.js`: poblado histórico de 3 meses.
- `docker-compose.yml`: levanta `postgres:16-alpine` local (`5433:5432`) montando `Dressly_DB.sql`.

## 6. Hallazgos Críticos de Base de Datos

1. **IDs manuales sin `@default(autoincrement())`**: los 44 modelos en `schema.prisma` declaran `@id` sin `autoincrement()`, obligando a calcular o bloquear tablas (`LOCK TABLE ... IN SHARE ROW EXCLUSIVE MODE` en `offline.controller.ts:66`) para evitar colisiones.
2. **Columnas `CHECK` no gestionadas por Prisma**: `schema.prisma` incluye múltiples advertencias de `check-constraints` que no se reflejan automáticamente en migraciones Prisma.
3. **Modelado dual JSON vs SQL en SaaS**: mantener `saas_master_users.json`, `saas_plans.json`, `tenants_company.json`, `tenants_saas_meta.json`, etc. en disco no escala en despliegues multi-instancia ni ofrece transacciones ACID ni respaldos homogéneos.
4. **Tabla `offline-*` fuera de `schema.prisma`**: reduce seguridad de tipos y dificulta la introspección/evolución del esquema.
5. **Backups JSON y dumps trackeados en Git**: `backend/data/backups/*.json` y `backend/backups/access-functions-*.json` están versionados en el repositorio.
6. **Estado real verificado en Azure PostgreSQL (`fashionstore-postgres`):**
   - La base **`SaaS`** cuenta con sus 15 tablas originales + **`empresa_config`** (`logo_url`, `qr_*`, `max_quota_mb`, `max_connections`), **`saas_tenant_appearance`** (4 apariencias migradas desde `dressly_db`), **`device_token`** (tokens FCM persistentes) y los **5 tenants sincronizados** (`dressly`, `urbanly`, `aura-sport`, `auronhouse`, `madkat`).
   - Las **5 bases de tenant** tienen **48 tablas** tras aplicar `offline-schema.sql` en `auronhouse_db` y `madkat_db`. Los 4 modelos `offline_*` ya están sincronizados en `backend/prisma/schema.prisma`, y `provisionTenantDatabase()` ya ejecuta `offline-schema.sql` para toda empresa nueva.
   - `venta` no tiene `id_sucursal` en ninguna BD (`reports-ai.service.ts` ya fue corregido usando `Prisma.sql` + `$queryRaw` vía `empleado_sucursal`). `venta.codigo_qr_svg` solo existe en `dressly_db` y no se referencia en código.
   - `APPEARANCE_STORAGE=postgres` está activo en `dressly-api` (y `AppearanceStorageService` ahora apunta a `SaaS.saas_tenant_appearance`). La copia previa en `dressly_db` puede borrarse después de desplegar `livison` → `main`.
   - `SaaS.planes_suscripcion` + `SaaS.suscripcion` alimentan en memoria a `plan-access.ts` (`onModuleInit`, refresco cada 60 s y tras mutaciones en `SaasDbService`), y `SaasPlansService` opera sobre el `Pool` singleton de `SaasDbService`.
   - `SaaS.historial_backups` (con columnas aditivas `total_tablas`, `total_registros`, `descripcion`) centraliza el manifiesto de backups tanto para `CU09` (tenant) como para `saas-backups` (Super Admin). `.github/workflows/deploy-backend.yml` ya no empaqueta `data/`.
