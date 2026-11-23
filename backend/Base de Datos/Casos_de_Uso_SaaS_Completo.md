# Catálogo Integral de Casos de Uso — FashionStore SaaS Multi-Tenant
**Metodología de Desarrollo:** ICONIX (UML 2.5 / Estándar OMG)  
**Versión:** 4.0 (Arquitectura Enterprise SaaS, PWA Offline y 9 Módulos Funcionales)  
**Fecha de Actualización:** Noviembre 2026  

---

## 1. Estructura Modular del Sistema

El sistema se estructura en **9 Módulos de Dominio** para la gestión integral de cada tienda (tenant) y plataforma SaaS, con un total de **45 Casos de Uso nucleares**:

```
FASHIONSTORE SAAS — ARQUITECTURA MODULAR ICONIX (45 CASOS DE USO)
├── Módulo 0: SaaS y Multi-Tenant (CU01 al CU09)
├── Módulo 1: Usuarios y Seguridad (CU10 al CU19)
├── Módulo 2: Catálogo, Proveedores y Recomendaciones (CU20 al CU24)
├── Módulo 3: Sucursales e Inventario (CU26 al CU29)
├── Módulo 4: Reservas de Prendas (CU30 al CU32)
├── Módulo 5: Ventas y Facturación (CU33 al CU38)
├── Módulo 6: Experiencia Móvil Interactiva (CU39)
├── Módulo 7: Inteligencia de Negocios y Reportes (CU40 al CU43)
└── Módulo 8: Aplicación Web Progresiva y Operación Offline (CU44 al CU46)
```

---

## 2. Catálogo Oficial de Casos de Uso

### Módulo 0 — SaaS y Multi-Tenant (CU01 al CU09)
* **CU01 - Gestionar Sistema SaaS:** Parametrización maestra de la plataforma SaaS (monedas soportadas, endpoints globales, políticas de servicio y términos legales).
* **CU02 - Gestionar Planes de Suscripción:** Definición, tarifación y características de los 5 planes oficiales (Plan Prueba, Plan Básico, Plan Premium, Plan Corporativo y Plan Empresarial).
* **CU03 - Aprovisionar Tenant:** Creación automatizada del entorno del nuevo cliente empresarial: creación de la base de datos o esquema dedicado, inicialización de roles maestros y migración de catálogos base.
* **CU04 - Gestionar Dashboard de Super Admin:** Consola ejecutiva global con métricas de MRR (Ingresos Recurrentes Mensuales), ARR, churn rate, número de empresas activas y uso agregado de recursos.
* **CU05 - Gestionar Monitoreo de Tenant:** Supervisión en vivo de salud por empresa (conexiones concurrentes a PostgreSQL, consumo de almacenamiento en Azure Blob Storage y registros de telemetría de fallos).
* **CU06 - Registrar Datos de Empresa:** Captura durante el alta de inquilino de la información corporativa: Razón Social, Nombre Comercial, Slug identificador (`dressly`, `urbanly`), NIT y país de operación.
* **CU07 - Registrar Datos de Cliente:** Registro del primer contacto y representante de la empresa adquiriente para facturación periódica de la suscripción.
* **CU08 - Gestionar Usuario Admin Tenant:** Creación de las credenciales raíz (correo corporativo y contraseña protegida con BCrypt) para el administrador general de la empresa registrada.
* **CU09 - Gestionar Módulos y Funciones:** Asignación dinámica de casos de uso disponibles según el nivel de suscripción contratado (filtrado de módulos en tiempo real).

---

### Módulo 1 — Usuarios y Seguridad (CU10 al CU19)
* **CU10 - Gestionar Acceso al Sistema:** Autenticación por correo y contraseña con emisión de JSON Web Token (JWT) firmado, validación de estado de cuenta y registro de IP en bitácora.
* **CU11 - Registrar y Gestionar Perfil de Cliente:** Auto-registro público de clientes finales en la tienda del tenant, gestión de datos personales, tallas predilectas y acumulación de puntos de fidelidad.
* **CU12 - Gestionar Contraseña:** Flujo de autoservicio para restablecimiento de clave mediante token criptográfico hash de un solo uso con caducidad temporal enviado por email.
* **CU13 - Gestionar Usuarios:** Catálogo administrativo de cuentas de usuarios dentro de la empresa (creación, edición de datos, reseteo de claves y suspensión de acceso).
* **CU14 - Gestionar Roles y Permisos:** Matriz granular RBAC (Role-Based Access Control) para asignar permisos de solo lectura o edición por caso de uso a cada perfil operativo.
* **CU15 - Gestionar Empleados:** Administración del personal de la empresa (carnet de identidad, contrato, cargo, fecha de ingreso y asignación a una sucursal específica).
* **CU16 - Gestionar Empresas:** Configuración corporativa y parametrización de cuentas bancarias receptoras de cobros QR por banco oficial boliviano (Banco Unión, BCP, Ganadero, BNB, etc.).
* **CU17 - Personalizar Apariencia:** Configuración del tema visual de la vitrina digital (paleta cromática corporativa, logotipo en Azure Blob y tipografías).
* **CU18 - Gestionar Backups y Restore:** Ejecución manual o programada de respaldos lógicos completos de la base de datos de la empresa y restauración controlada desde Azure Storage.
* **CU19 - Consultar Bitácora:** Visualización de auditoría inmutable de eventos críticos (logins, modificaciones de stock, cierres de turno, cambios de precios) con trazabilidad de usuario y timestamp.

---

### Módulo 2 — Catálogo, Proveedores y Recomendaciones (CU20 al CU24)
* **CU20 - Consultar Catálogo de Productos:** Exploración pública y administrativa del catálogo con búsqueda insensible a acentos y filtros combinados (categoría, temporada, género, talla, color y precio).
* **CU21 - Consultar Detalle y Disponibilidad de Producto:** Ficha técnica de la prenda, fotografías en alta definición alojadas en Azure Storage, selector de talla/color y disponibilidad por sucursal física.
* **CU22 - Gestionar Catálogo de Productos:** Alta, edición y discontinuación de prendas, asignación de precios base y generación automática de variantes (SKU) por combinación talla/color.
* **CU23 - Gestionar Proveedores:** Directorio de fabricantes textiles, plazos de abastecimiento, listas de precios mayoristas y registro de contactos comerciales.
* **CU24 - Obtener Recomendaciones de Prendas mediante IA:** Algoritmo que sugiere prendas complementarias o similares analizando interacciones previas del cliente y similitud semántica de atributos.

---

### Módulo 3 — Sucursales e Inventario (CU26 al CU29)
* **CU26 - Gestionar Ciudades y Sucursales:** Mantenimiento de sedes físicas (dirección exacta, ciudad, teléfono, geolocalización y capacidad operativa).
* **CU27 - Consultar Sucursales:** Localizador de tiendas en vitrina digital con visualización de horarios, direcciones y números de contacto para clientes.
* **CU28 - Consultar Inventario:** Monitor en tiempo real de existencias físicas por prenda, talla y sucursal, con desglose de unidades libres, unidades apartadas por reserva y alertas de quiebre de stock.
* **CU29 - Gestionar Movimientos de Inventario:** Registro auditable de entradas por compra a proveedor, salidas por merma/falla, transferencias entre sucursales y ajustes por recuento físico.

---

### Módulo 4 — Reservas de Prendas (CU30 al CU32)
* **CU30 - Realizar Reserva de Prendas:** Bloqueo temporal de unidades de inventario (ventana de 48 horas) a nombre de un cliente para su prueba presencial en tienda.
* **CU31 - Consultar y Cancelar Reserva:** Visualización del historial de reservas del cliente y cancelación voluntaria anticipada liberando de inmediato el stock al inventario general.
* **CU32 - Gestionar Reserva en Sucursal:** Verificación física por parte del dependiente del código de reserva del cliente, asignación de vestidor y posterior conversión a venta o cancelación por inasistencia.

---

### Módulo 5 — Ventas y Facturación (CU33 al CU38)
* **CU33 - Gestionar Carrito de Compras:** Carrito digital con cálculo de subtotales, aplicación de promociones por temporada y validación concurrente de existencias.
* **CU34 - Realizar Compra Digital:** Flujo de checkout con selección de entrega (retiro en sucursal o despacho a domicilio), registro de orden y liquidación contable.
* **CU35 - Consultar Historial de Compras:** Consulta por parte del cliente o cajero del estado de órdenes anteriores y descarga de notas de venta y facturas en formato PDF.
* **CU36 - Procesar Pago Electrónico:** Integración dual de pasarelas: cobro internacional en USD con tarjeta mediante **Stripe Checkout** y cobro nacional en Bolivianos mediante **Stereum QR Simple** interoperable.
* **CU37 - Registrar Venta Presencial:** Punto de venta (POS) para cajeros con lector de código de barras, cobro en efectivo con cálculo de vuelto o cobro con QR en pantalla, y descuento automático de stock.
* **CU38 - Devolución de Productos:** Gestión post-venta de retornos por cambio de talla o defecto, verificación de comprobante original, retorno de stock y generación de nota de crédito o reembolso.

---

### Módulo 6 — Experiencia Móvil Interactiva (CU39)
* **CU39 - Utilizar Vestidor Virtual:** Módulo móvil interactivo (React Native / Three.js / Expo) que proyecta prendas en 3D sobre la silueta del cliente mediante la cámara del smartphone o avatares ajustados a sus medidas corporales.

---

### Módulo 7 — Inteligencia de Negocios y Reportes (CU40 al CU43)
* **CU40 - Consultar Dashboard:** Panel analítico tipo Power BI con métricas de conversión, modelos supervisados de predicción de demanda de inventario (4 semanas) y segmentación no supervisada de clientes (RFM vía K-Means).
* **CU41 - Gestionar Reportes Predefinidos:** Generación y descarga estructurada de reportes periódicos operacionales (Ventas, Inventario, Arqueos de Caja) exportables en PDF vectorial y Excel multi-hoja.
* **CU42 - Gestionar Reportes QBE (Query by Example):** Constructor visual de reportes ad-hoc donde el usuario define campos, operadores condicionales, ordenamientos y agrupamientos con gráficos dinámicos.
* **CU43 - Gestionar Reportes por Voz:** Asistente analítico interactivo que interpreta órdenes verbales o escritas en lenguaje natural (LLM) y las convierte en consultas analíticas seguras y visualizaciones gráficas instantáneas.

---

### Módulo 8 — Aplicación Web Progresiva y Operación Offline (CU44 al CU46)
* **CU44 - Gestionar Sistema Offline:** Inicialización de terminal de venta física mediante precarga de catálogo, precios vigentes y token de turno (apertura con fondo inicial) para operar fuera de línea.
* **CU45 - Gestionar Datos Offline:** Registro y almacenamiento local en IndexedDB del navegador de transacciones de venta en efectivo, cálculo local de comprobantes provisionales y arqueo físico temporal.
* **CU46 - Sincronizar Datos Offline a Online:** Protocolo de envío masivo de operaciones encoladas cuando se restablece la conexión al servidor, con resolución de colisiones y conciliación administrativa de cierre de turno.

---

## 3. Matriz de Permisos por Rol (RBAC)

| Módulo | Casos de Uso | Super Admin | Administrador Tenant | Encargado Sucursal | Cajero POS | Cliente |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **M0: SaaS Multi-Tenant** | CU01 - CU09 | **Control Total** | CU06, CU07, CU08 | - | - | CU07 |
| **M1: Seguridad** | CU10 - CU19 | - | **Control Total** | CU10, CU12 | CU10, CU12 | CU10, CU11, CU12 |
| **M2: Catálogo** | CU20 - CU24 | - | **Control Total** | CU20, CU21, CU23 | CU20, CU21 | CU20, CU21, CU24 |
| **M3: Inventario** | CU26 - CU29 | - | **Control Total** | **Control Total** | CU27, CU28 | CU27 |
| **M4: Reservas** | CU30 - CU32 | - | **Control Total** | **Control Total** | CU32 | CU30, CU31 |
| **M5: Ventas** | CU33 - CU38 | - | **Control Total** | CU37, CU38 | CU37, CU38, CU36 | CU33, CU34, CU35, CU36 |
| **M6: Móvil 3D** | CU39 | - | - | - | - | **Acceso Total** |
| **M7: BI & Reportes** | CU40 - CU43 | - | **Control Total** | CU41 | - | - |
| **M8: Offline PWA** | CU44 - CU46 | - | CU46 (Auditoría) | CU46 (Conciliación) | **Operación Total** | - |
