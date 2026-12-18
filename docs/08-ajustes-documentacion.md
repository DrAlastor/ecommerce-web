# Ajustes Exclusivos de Documentación (PDFs y `README.md`)

> Lista curada de cambios que **solo requieren editar los documentos** (`Grupo 27 Primer Parcial.pdf`, `Grupo20.pdf` / `Doc SI2P2` y `README.md`), sin necesidad de programar nuevas funcionalidades, para que la documentación refleje exactamente el sistema real (`livison`, commit `62b0a5e`).

## 1. Pasarelas de Pago y Servicios Externos

- [ ] **Reemplazar `Libélula` y `PayPal` por `Stripe` y `Stereum`:**
  - En `Grupo 27 Primer Parcial.pdf`, sustituir las secciones/menciones operativas de **Libélula** y **PayPal** (o dejarlas únicamente como *marco teórico / alternativas evaluadas*).
  - Documentar las pasarelas reales implementadas:
    - **Stripe** (PaymentIntent y Checkout Session, tanto para compras digitales/POS como para suscripciones SaaS).
    - **Stereum** (cobros mediante QR boliviano / cripto / stablecoins en checkout SaaS).
- [ ] **Aclarar validación de pagos Stripe (sin webhooks):**
  - En `Grupo20.pdf`, explicar que **el sistema sí valida cada pago en el backend** consultando `stripe.checkout.sessions.retrieve(sessionId)` y exigiendo `session.payment_status === 'paid'` (además de coincidencia de `empresa`, `plan` y `adminEmail` en el onboarding SaaS).
  - Aclarar que los **webhooks asíncronos de Stripe** quedan como *mejora futura* para escenarios donde el usuario cierre la ventana antes del retorno.
- [ ] **Actualizar motor de IA (`Ollama / Qwen3` → `Google Gemini`):**
  - En `Grupo20.pdf`, dejar **Ollama / Qwen3** explícitamente como *propuesta local evaluada* y documentar que la implementación activa utiliza **Google Gemini** (`GEMINI_API_KEY`) para reportes conversacionales IA, interpretación QBE y Try-On fotográfico.

## 2. Alcance Web y Casos de Uso a Ajustar en Texto

- [ ] **Eliminar / reclasificar `CU26 — Escanear Producto` (`Grupo 27`):**
  - En alcance **full web**, no tiene sentido incluir un escáner nativo de código de barras ni de cámara para inventario.
  - Conservar el **QR de pago** (que sí tiene valor real en checkout y POS).
  - Respecto al código de barras visual en el comprobante de reserva (`ReservationReceiptModal.tsx`), aclararlo como *identificador visual decorativo del código de reserva* o reemplazarlo por un QR/código legible si se prefiere.
  - Eliminar la colisión numérica entre `CU26 Escanear Producto` y `CU26 Devolución de Productos` dentro de `Grupo 27`.
- [ ] **Precisar `CU03 — Aprovisionar Tenant` (`Grupo20.pdf`):**
  - Aclarar que no es una pantalla manual separada del Super Admin, sino un **proceso automático** (`provisionTenantDatabase`) ejecutado dentro de `CU07 company.service.ts` al registrarse una nueva empresa desde `/` (crea la BD física `<tenant>_db`, aplica esquema/semillas y crea el usuario administrador inicial).
- [ ] **Precisar `CU06 — Registrar Datos de Empresa` (`Grupo20.pdf`):**
  - Mientras no se migre de JSON a `SaaS.sql`, indicar que los datos de la empresa se capturan en `POST /users-security/company/register` y actualmente se persisten en `backend/data/tenants_company.json` (y el SQL `SaaS.sql` representa el modelo relacional objetivo).
- [ ] **Precisar `CU07 — Registrar Datos de Cliente` (`Grupo20.pdf`):**
  - Aclarar que en `Grupo20.pdf` este CU se refiere a los datos de facturación del **suscriptor SaaS** (la empresa que compra el plan).
  - Distinguirlo explícitamente de los **clientes finales de cada tienda**, que **sí** se guardan en PostgreSQL (tablas `usuario` y `cliente` de cada BD de tenant: `dressly_db`, `urbanly_db`, etc.) vía `POST /auth/register`.
- [ ] **Precisar `CU08 — Gestionar Usuario Admin Tenant` (`Grupo20.pdf`):**
  - Aclarar que cubre la creación del **administrador principal inicial** durante el onboarding de la empresa (`CU06` + `CU07`) y su administración posterior dentro del propio tenant (`CU04`/`CU06`), no un panel separado de administración de usuarios dentro de Super Admin.
- [ ] **Precisar `CU09 — Gestionar Módulos y Funciones` (`Grupo20.pdf`):**
  - Aclarar que **la asignación dinámica de módulos y funciones a roles sí está implementada** (`CU05 roles.controller.ts`: `getModulesTree` y `updatePermissions` sobre `rol_funcion`, respetando el plan vía `plan-access.ts` y `FunctionGuard`).
  - Indicar que el catálogo base de módulos y funciones viene predefinido por semilla (no requiere CRUD para inventar módulos nuevos desde la interfaz).

## 3. Consistencia de Planes, URLs, Offline y Numeración

- [ ] **Alinear regla de `permite_ml_analytics` (`Grupo20.pdf` sección 1.7.3):**
  - Si se mantiene el comportamiento actual del código (`saas_plans.json`), cambiar el texto *"analítica ML desde Corporativo"* por *"analítica ML habilitada en todos los planes"* (si en cambio deciden restringirla en negocio, entonces sí se ajusta `saas_plans.json`).
- [ ] **Unificar URL de producción en `README.md` y docs:**
  - Usar siempre el dominio oficial `https://fashion-store.website` (y `https://www.fashion-store.website` / host SWA `https://proud-field-01d6da510.1.azurestaticapps.net`) y retirar referencias antiguas a `proud-pond-01d50030f.6.azurestaticapps.net`.
- [ ] **Estado real de Offline Web vs Móvil (`Grupo20.pdf` 1.6.2):**
  - Documentar que **Web PWA POS offline** cuenta con IndexedDB, apertura/cierre de caja y sincronización idempotente (`offline.controller.ts`).
  - Mantener **SQLite** y cola transaccional en Android/móvil como *trabajo pendiente / fase futura* (hoy usa `AsyncStorage`).
- [ ] **Unificar tabla maestra de equivalencia de Casos de Uso:**
  - Incluir como anexo la tabla que mapea la numeración de `Grupo 27` (`CU01–CU27`), `Grupo20` (`CU01–CU18`), el código (`CU01–CU33`) y `Casos_de_Uso_SaaS_Completo.md` (`CU01–CU46`).
- [ ] **Actualizar sección de seguridad (`Grupo20.pdf`):**
  - Incorporar las mejoras aplicadas en `livison`: allowlist CORS, cabeceras defensivas, rate limiting, `FunctionGuard` completo en POS/devoluciones, validación anti-SSRF en vestidor AR, aislamiento cross-tenant en empresas y eliminación del fallback JWT / bypass `Admin123*`.

## 4. Temas que NO son solo documentación (requieren código/BD si deciden hacerlos)

1. Migrar persistencia SaaS desde `backend/data/*.json` hacia las 15 tablas de `backend/Base de Datos/SaaS.sql`.
2. Verificar/corregir `venta.id_sucursal` en `reports-ai.service.ts:758-762` (`SEC-10`).
3. Añadir webhooks de Stripe si quieren conciliación automática aunque el cliente cierre el navegador.
4. Pulir Offline Web y completar Offline transaccional (SQLite) en Android si lo presentarán en móvil.
