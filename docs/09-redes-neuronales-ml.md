# Módulo de Redes Neuronales y Machine Learning (`ml-service` + `CU29`)

> Documentación técnica y académica completa del módulo real de redes neuronales (supervisadas y no supervisadas) implementado en la rama `livison`.
> Sustituye la implementación previa en TypeScript que mezclaba datos sintéticos (`Math.sin`) y métricas fijas (`r2Score: 0.91`, `silhouetteScore: 0.74`).

## 1. Arquitectura General

```
Frontend React (CU29)
  └─ NeuralAnalyticsTab
       ├─ DemandForecastingView       (Supervisado: DEMAND_MLP)
       ├─ RfmSegmentationView         (No Supervisado: CUSTOMER_AE + K-Means++)
       └─ AnomalyDetectionView        (No Supervisado: ANOMALY_AE)
            │
            ▼  JWT + FunctionGuard + Plan CORPORATIVO+
Backend NestJS (CU29)
  └─ NeuralAnalyticsService
       ├─ Extrae datos reales aislados por tenant vía PrismaService
       ├─ Llama por HTTP seguro (X-ML-Service-Token) a ml-service
       └─ Persiste corridas, métricas y resultados en PostgreSQL: ml_model_run
            │
            ▼  Solo JSON (ml-service NUNCA recibe credenciales de BD)
Microservicio Python (ml-service/)
  └─ FastAPI + PyTorch CPU + scikit-learn + NumPy
       ├─ POST /train/demand          -> DEMAND_MLP
       ├─ POST /train/customers       -> CUSTOMER_AE + KMeans++
       └─ POST /train/anomalies       -> ANOMALY_AE
```

### Decisiones clave de diseño
- **Cero datos inventados:** si un tenant no alcanza el mínimo de datos reales, el servicio devuelve `status: "INSUFFICIENT_DATA"` con la razón exacta y la UI muestra un estado vacío informativo.
- **Sin Monte Carlo en la UI de ML:** `Grupo20.pdf` no exige Monte Carlo; el tercer sub-tab fue reemplazado por el **Autoencoder de Detección de Anomalías (`ANOMALY_AE`)**, que aporta valor real de auditoría y seguridad. El endpoint `GET /reports/ai/scenarios` se mantiene en backend solo por compatibilidad, corregido (rango real de fechas, *bootstrap* sobre ventas reales, PRNG determinista y `INSUFFICIENT_DATA`).
- **Aislamiento de seguridad:** `ml-service` no conoce `DATABASE_URL` ni se conecta a PostgreSQL. La comunicación NestJS → Python se autentica con `X-ML-Service-Token` validado en tiempo constante (`hmac.compare_digest`). En producción (`ML_ENVIRONMENT=production`), el servicio responde `503` si `ML_SERVICE_TOKEN` no está configurado.

## 2. Los 3 Modelos Neuronales Reales

### 2.1 Modelo Supervisado — `DEMAND_MLP` (Pronóstico de Demanda)
- **Archivo:** `ml-service/app/models/demand_mlp.py`
- **Objetivo de negocio:** pronosticar unidades e ingresos semanales a 4 semanas e identificar productos/sucursales que requieren reposición según rotación real.
- **Arquitectura PyTorch:** `9 → 16 (LeakyReLU 0.1) → 8 (LeakyReLU 0.1) → 1` (lineal), optimizador `Adam(lr=0.025, weight_decay=1e-2)`, `MSELoss`, semilla fija (`seed=42`) y *early stopping* con restauración del mejor checkpoint de validación.
- **Variables de entrada (`X`):** `lag_4`, `lag_3`, `lag_2`, `lag_1`, `trend`, `rolling_mean_4`, `sin(semana_iso)`, `cos(semana_iso)`, `avg_price`.
- **Anti-fuga de datos:** partición estrictamente **temporal** (últimas `25%` semanas como *hold-out*, mínimo 2, máximo 6). La normalización Z-score (`xMean`, `xStd`, `yMean`, `yStd`) se ajusta **únicamente** en `train`.
- **Validación contra líneas base (`Grupo20.pdf` §1.14.6):** calcula `MAE`, `RMSE`, `MAPE` y `R²` reales en validación y los compara contra **Media Móvil (4 sem)** y **Naïve (sem anterior)**, declarando al ganador real por menor `MAE`.
- **Reabastecimiento real:** calcula demanda diaria por `(id_producto_variante, id_sucursal)` usando únicamente `detalle_venta` real dividido entre los días reales transcurridos.
- **Mínimo de datos:** `≥ 5` ventas válidas y `≥ 10` semanas calendario entre la primera y la última venta real.

### 2.2 Modelo No Supervisado — `CUSTOMER_AE` (Segmentación en Espacio Latente 2D)
- **Archivo:** `ml-service/app/models/customer_ae.py`
- **Objetivo de negocio:** comprimir el comportamiento real de cada comprador en un plano 2D (`z₁`, `z₂`) y agruparlo en segmentos accionables (*VIP*, *En Riesgo de Abandono*, *Leales y Potenciales*, *Nuevos u Ocasionales*).
- **Arquitectura PyTorch:** Autoencoder simétrico `8 → 6 (LeakyReLU) → 2 (Bottleneck lineal) → 6 (LeakyReLU) → 8`, `Adam(lr=0.025, weight_decay=1e-3)`, `MSELoss`, `seed=42`.
- **Variables de entrada (`X`, solo compradores con `≥ 1` compra):** `log1p(recency_days)`, `log1p(frequency)`, `log1p(monetary_total)`, `log1p(avg_ticket)`, `distinct_categories`, `digital_ratio`, `log1p(total_units)`, `log1p(reservations_count)`.
- **Clustering posterior:** `scikit-learn` `KMeans(init='k-means++', n_init=20, random_state=42)` sobre el espacio latente 2D `(z₁, z₂)`. Calcula `silhouette_score`, `inertia` y `reconstructionMse` reales.
- **Etiquetado dinámico:** los nombres de cluster se asignan según los centroides reales (no por índice fijo `0..3`). Los clientes sin compras se excluyen del entrenamiento y se informan en `nonBuyersCount`.
- **Mínimo de datos:** `≥ 4` compradores reales (`frequency > 0` y `monetary > 0`).

### 2.3 Modelo No Supervisado — `ANOMALY_AE` (Detección de Anomalías Operativas)
- **Archivo:** `ml-service/app/models/anomaly_ae.py`
- **Objetivo de negocio:** detectar ventas con patrones atípicos (descuentos inusuales, montos extremos, combinaciones raras de unidades/canal/hora) para revisión administrativa.
- **Arquitectura PyTorch:** Autoencoder simétrico `8 → 6 (LeakyReLU) → 2 (Bottleneck lineal) → 6 (LeakyReLU) → 8`.
- **Robustez ante outliers:** usa **`RobustScaler`** (mediana/IQR), recorte de entrenamiento `[-5, 5]` y **`SmoothL1Loss(beta=0.5)`** para evitar que una venta extrema secuestre los gradientes y se memorice a sí misma.
- **Variables de entrada (`X`):** `log1p(subtotal)`, `discount_ratio`, `log1p(total)`, `log1p(total_units)`, `log1p(avg_unit_price)`, `is_digital`, `sin(hora)`, `cos(hora)`.
- **Detección y explicabilidad:** marca las ventas cuyo error cuadrático medio de reconstrucción supera el **percentil 95** (`p95`) e informa las 2 variables con mayor error individual como explicación legible.
- **Mínimo de datos:** `≥ 12` ventas válidas reales.

## 3. Persistencia por Tenant (`ml_model_run`)

Definida en `backend/prisma/ml-schema.sql` y sincronizada en `backend/prisma/schema.prisma`. Se aplica automáticamente en `CompanyService.provisionTenantDatabase()` y ya está creada en las 5 bases de producción (`dressly_db`, `urbanly_db`, `aura_sport_db`, `auronhouse_db`, `madkat_db`).

Columnas clave: `id (UUID)`, `model_type`, `branch_id`, `status (READY | INSUFFICIENT_DATA)`, `engine`, `reason`, `min_required`, `data_from`, `data_to`, `sample_count`, `metrics_json`, `result_json`, `weights_summary`, `trained_by`, `trained_at`.

## 4. Endpoints del Backend NestJS (`CU29`)

Todos requieren `JwtAuthGuard`, `FunctionGuard` y plan **`CORPORATIVO+`** (`permite_ml_analytics = true`).

| Método | Ruta | Permiso | Descripción |
|---|---|---|---|
| `POST` | `/reports/ai/train` | `Edición` | Extrae datos reales del tenant, invoca `ml-service` y guarda corridas en `ml_model_run`. |
| `GET` | `/reports/ai/predictions?branchId=` | `Lectura` | Devuelve la última corrida `DEMAND_MLP` (o `NOT_TRAINED` / `INSUFFICIENT_DATA`). |
| `GET` | `/reports/ai/rfm-clusters` | `Lectura` | Devuelve la última corrida `CUSTOMER_AE` con coordenadas latentes `(latentX, latentY)`. |
| `GET` | `/reports/ai/anomalies` | `Lectura` | Devuelve la última corrida `ANOMALY_AE` con distribución MSE y alertas `ALTA`/`MEDIA`. |
| `GET` | `/reports/ai/scenarios` | `Lectura` | Simulación Monte Carlo corregida (solo compatibilidad API; sin uso en UI). |

## 5. Despliegue y Variables de Entorno

### En `ml-service/`
- `ML_SERVICE_TOKEN`: secreto aleatorio largo compartido con NestJS.
- `ML_ENVIRONMENT`: `production` (exige `ML_SERVICE_TOKEN`) o `development`.
- Despliegue recomendado en Azure: contenedor Docker (`ml-service/Dockerfile`, usuario no-root `mlapp`, PyTorch CPU) en **Azure Container Apps** o **Azure Web App for Containers** en `chilecentral`.

### En `backend/` (`dressly-api`)
- `ML_SERVICE_URL`: URL interna o HTTPS del microservicio `ml-service` (por defecto local `http://127.0.0.1:8000`).
- `ML_SERVICE_TOKEN`: mismo secreto configurado en `ml-service`.

## 6. Ejecución Local y Pruebas

```bash
# Microservicio Python (PyTorch CPU + scikit-learn)
cd ml-service
.venv/bin/python -m pytest -v
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000

# Backend NestJS
cd backend
npm run build
npm test

# Frontend React
cd frontend
npm run build
```
