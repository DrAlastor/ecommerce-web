# Guía Oficial de Diagramas — UML 2.5+ en XML para draw.io

> **Regla obligatoria para asistentes y equipo:**
> Cada vez que se solicite crear, actualizar o revisar un diagrama del proyecto, **revisa primero este archivo**, selecciona el tipo correcto de **UML 2.5 o superior** según la especificación de referencia y genera el resultado en **código XML válido para draw.io (`diagrams.net`)**.

## 1. Fuente de Verdad del Estándar

- **Especificación:** OMG UML 2.5 (y superior).
- **Documentación oficial de referencia:** [https://www.uml-diagrams.org/uml-25-diagrams.html](https://www.uml-diagrams.org/uml-25-diagrams.html)
- **Formato de entrega:** XML nativo de draw.io (`<mxfile> ... <diagram> ... <mxGraphModel> ... </mxGraphModel> </diagram> </mxfile>`), listo para abrir directamente en [draw.io](https://app.diagrams.net/) o guardar como archivo `.drawio` en esta misma carpeta (`docs/diagramas/`).
- **Regla visual obligatoria:** **Prohibido usar emojis** dentro de etiquetas, actores, notas o leyendas. Usa únicamente notación UML estándar y texto limpio.

## 2. Flujo Obligatorio al Pedir un Diagrama

1. **Consultar este `README.md`** y validar las reglas de notación del tipo UML 2.5 requerido.
2. **Consultar los documentos de auditoría en `docs/`** (`01-arquitectura-general.md`, `02-funcionalidades-modulos.md`, `03-api-rutas-backend.md`, `04-frontend-web.md`, `06-base-de-datos.md`) y el código fuente real para que clases, endpoints, tablas, actores y flujos sean 100% fieles al sistema.
3. **Elegir el tipo de diagrama UML 2.5 exacto** que responda a la necesidad (ver sección 3).
4. **Aplicar notación estricta UML 2.5** (estereotipos, multiplicidades, visibilidad, conectores y fragmentos combinados según sección 4).
5. **Generar XML válido de draw.io** siguiendo la estructura y estilo de la sección 5 (sin solapamientos, IDs únicos, coordenadas ordenadas).
6. **Validar el XML** (etiquetas bien cerradas, caracteres especiales escapados `&lt;`, `&gt;`, `&amp;`, `&quot;`, sin comillas rotas en `style` ni atributos duplicados).

## 3. Taxonomía Oficial de los 14 Diagramas UML 2.5

Según `uml-diagrams.org/uml-25-diagrams.html`, UML 2.5 divide los 14 diagramas oficiales en **2 categorías principales**:

### 3.1 Diagramas de Estructura (Vista Estática) — 7 tipos
| Tipo UML 2.5 | Cuándo usarlo en este proyecto |
|---|---|
| **Class Diagram** (Clases) | Modelos de dominio, entidades Prisma/BD, servicios, DTOs, relaciones y multiplicidades. |
| **Object Diagram** (Objetos) | Instancias concretas en un instante dado (ej. estado de un pedido o tenant en tiempo de ejecución). |
| **Package Diagram** (Paquetes) | Organización de módulos NestJS / React (`modules/*`, `common/*`, `shared/*`) y sus dependencias. |
| **Component Diagram** (Componentes) | Componentes de software, interfaces provistas (`lollipop`) y requeridas (`socket`), conectores entre Web, API, IA, Stripe, Stereum y PostgreSQL. |
| **Composite Structure Diagram** | Estructura interna de un componente complejo (partes, puertos y conectores internos, ej. motor de sincronización offline). |
| **Deployment Diagram** (Despliegue) | Infraestructura física/cloud: Azure App Service, Azure Static Web Apps, Azure PostgreSQL Flexible Server, Blob Storage, dispositivo móvil Android. |
| **Profile Diagram** (Perfiles) | Extensiones y estereotipos personalizados de UML para el dominio (ej. `«tenant»`, `«guard»`, `«offline»`). |

### 3.2 Diagramas de Comportamiento (Vista Dinámica) — 7 tipos
| Tipo UML 2.5 | Subgrupo | Cuándo usarlo en este proyecto |
|---|---|---|
| **Use Case Diagram** (Casos de Uso) | General | Alcance funcional, actores (`Super Admin`, `Administrador`, `Empleado`, `Cliente`, `Stripe`, `Gemini`) y relaciones `«include»`/`«extend»`. |
| **Activity Diagram** (Actividades) | General | Flujos de negocio, algoritmos, checkout, sincronización offline, cierre de caja, decisión/bifurcación (`fork`/`join`). |
| **State Machine Diagram** (Máquina de Estados) | General | Ciclo de vida de entidades con estados: `reserva`, `venta`, `pago`, `orden_compra`, `devolucion`, `offline_cash_session`. |
| **Sequence Diagram** (Secuencia) | Interacción | Orden temporal de mensajes HTTP/internos entre Actor, Frontend, Guard, Controller, Service, Prisma/PostgreSQL y servicios externos. |
| **Communication Diagram** (Comunicación) | Interacción | Relaciones estructurales y mensajes numerados (`1: ...`, `1.1: ...`) entre objetos enlazados. |
| **Interaction Overview Diagram** | Interacción | Vista macro de flujo de control que encadena múltiples fragmentos o diagramas de interacción (`ref`). |
| **Timing Diagram** (Tiempos) | Interacción | Restricciones de tiempo reales (ej. expiración de `offline_preparation`, timeout HTTP `15000ms`, TTL de JWT). |

## 4. Reglas Estrictas de Notación UML 2.5

- **Clases:** rectángulo con 3 compartimentos (Nombre / Atributos / Operaciones). Visibilidad obligatoria: `+` público, `-` privado, `#` protegido, `~` paquete. Relaciones correctas:
  - Herencia/Generalización: línea sólida + triángulo hueco hacia la superclase.
  - Realización (interfaz): línea discontinua + triángulo hueco.
  - Dependencia: línea discontinua + punta abierta.
  - Asociación / Navegabilidad: línea sólida + punta abierta opcional + multiplicidades (`1`, `0..1`, `0..*`, `1..*`).
  - Agregación: rombo hueco en el contenedor. Composición: rombo relleno en el contenedor.
- **Casos de Uso:** actores fuera del rectángulo *System Boundary*; casos de uso en elipses dentro del límite. Usar `«include»` (flecha discontinua desde caso base hacia obligatorio) y `«extend»` (flecha discontinua desde opcional hacia base).
- **Secuencia:** líneas de vida (*lifelines*) con rectángulo superior y línea vertical discontinua; barras de activación (*execution occurrences*); mensaje síncrono (línea sólida + punta rellena), asíncrono (línea sólida + punta abierta), retorno (línea discontinua + punta abierta). Fragmentos combinados en marco con operador en esquina superior izquierda (`alt`, `opt`, `loop`, `par`, `break`, `ref`).
- **Actividades:** nodo inicial (círculo negro relleno), acciones (rectángulos redondeados), decisión/unión (rombo con guardas `[condición]`), bifurcación/sincronización (`fork`/`join`, barra gruesa), carriles (*swimlanes*) para separar Actor / Frontend / Backend / BD, nodo final (diana/bullseye).
- **Estados:** estado inicial, estados redondeados (opcional `entry /`, `do /`, `exit /`), transiciones `evento [guarda] / acción`, estado final.
- **Componentes y Despliegue:** usar estereotipos `«component»`, `«interface»`, `«artifact»`, `«device»`, `«execution environment»`; nodos 3D para infraestructura; protocolos en enlaces (`«HTTPS»`, `«TLS/PostgreSQL»`, `«REST/JSON»`).
- **Escapado XML de estereotipos:** escribir guillemets Unicode `«component»` o entidades escapadas `&lt;&lt;component&gt;&gt;` (nunca `<component>` sin escapar dentro de `value=""`).

## 5. Convenciones de XML para draw.io (`diagrams.net`)

### 5.1 Reglas de Construcción
- Raíz `<mxfile host="app.diagrams.net" modified="..." version="24.0.0" type="device">`.
- Cada diagrama dentro de `<diagram id="..." name="...">` con `<mxGraphModel dx="1422" dy="794" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1654" pageHeight="1169" math="0" shadow="0">`.
- Celdas raíz obligatorias: `<mxCell id="0"/>` y `<mxCell id="1" parent="0"/>`.
- **IDs únicos y semánticos** (ej. `cls_venta`, `ll_api`, `msg_01`, `act_validar`), nunca repetidos.
- **Etiquetas limpias**: `html=1;whiteSpace=wrap;` y saltos de línea con `&#xa;` o `<br>` escapado (`&lt;br&gt;`). **Sin emojis**.
- **Layout legible**: alinear en múltiplos de `10`, mínimo `40px` de separación entre elementos, enrutamiento ortogonal (`edgeStyle=orthogonalEdgeStyle;rounded=0;`) en diagramas estructurales y líneas rectas horizontales en secuencia.
- **Paleta profesional neutra**:
  - Fondo general blanco `#FFFFFF`.
  - Encabezados / contenedores primarios: `#1E293B` (texto `#FFFFFF`) o relleno suave `#F1F5F9` con borde `#475569`.
  - Componentes / Backend: relleno `#EEF2FF`, borde `#4F46E5`.
  - Base de datos / Persistencia: relleno `#ECFDF5`, borde `#059669`.
  - Alertas / Seguridad / Externos: relleno `#FEF3C7`, borde `#D97706`.
  - Tipografía estándar: `fontFamily=Helvetica;fontSize=11;`.

### 5.2 Plantilla Base XML para draw.io

```xml
<mxfile host="app.diagrams.net" type="device">
  <diagram id="uml-template" name="Plantilla UML 2.5">
    <mxGraphModel dx="1422" dy="794" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>

        <!-- Ejemplo de paquete / contenedor -->
        <mxCell id="pkg_backend" value="«package» Backend NestJS" style="shape=folder;fontStyle=1;tabWidth=120;tabHeight=24;tabPosition=left;html=1;whiteSpace=wrap;fillColor=#F1F5F9;strokeColor=#475569;align=left;verticalAlign=top;spacingTop=6;spacingLeft=10;fontFamily=Helvetica;fontSize=12;" vertex="1" parent="1">
          <mxGeometry x="80" y="60" width="380" height="220" as="geometry"/>
        </mxCell>

        <!-- Ejemplo de clase UML 2.5 (3 compartimentos) -->
        <mxCell id="cls_ejemplo" value="EjemploService" style="swimlane;fontStyle=1;align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;startSize=26;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=0;marginBottom=0;whiteSpace=wrap;html=1;fillColor=#EEF2FF;strokeColor=#4F46E5;fontFamily=Helvetica;fontSize=11;" vertex="1" parent="pkg_backend">
          <mxGeometry x="40" y="60" width="220" height="104" as="geometry"/>
        </mxCell>
        <mxCell id="cls_ejemplo_attr" value="- prisma: PrismaService" style="text;strokeColor=none;fillColor=none;align=left;verticalAlign=top;spacingLeft=6;spacingRight=4;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;whiteSpace=wrap;html=1;fontFamily=Helvetica;fontSize=11;" vertex="1" parent="cls_ejemplo">
          <mxGeometry y="26" width="220" height="26" as="geometry"/>
        </mxCell>
        <mxCell id="cls_ejemplo_sep" value="" style="line;strokeWidth=1;fillColor=none;align=left;verticalAlign=middle;spacingTop=-1;spacingLeft=3;spacingRight=3;rotatable=0;labelPosition=right;points=[];portConstraint=eastwest;strokeColor=#4F46E5;" vertex="1" parent="cls_ejemplo">
          <mxGeometry y="52" width="220" height="8" as="geometry"/>
        </mxCell>
        <mxCell id="cls_ejemplo_ops" value="+ ejecutar(dto: Dto): Promise&lt;Result&gt;" style="text;strokeColor=none;fillColor=none;align=left;verticalAlign=top;spacingLeft=6;spacingRight=4;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;whiteSpace=wrap;html=1;fontFamily=Helvetica;fontSize=11;" vertex="1" parent="cls_ejemplo">
          <mxGeometry y="60" width="220" height="26" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

## 6. Convención de Nombres de Archivos

Guardar los diagramas generados en `docs/diagramas/` con nombres descriptivos en kebab-case:
- `docs/diagramas/arquitectura-despliegue.drawio`
- `docs/diagramas/componentes-multi-tenant.drawio`
- `docs/diagramas/casos-de-uso-<modulo>.drawio`
- `docs/diagramas/secuencia-<cu>-<flujo>.drawio`
- `docs/diagramas/clases-<modulo>.drawio`
- `docs/diagramas/actividades-<flujo>.drawio`
- `docs/diagramas/estados-<entidad>.drawio`
