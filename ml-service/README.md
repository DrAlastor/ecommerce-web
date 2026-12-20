# FashionStore Neural Analytics Service (`ml-service`)

Microservicio FastAPI + PyTorch CPU + scikit-learn para las 3 redes neuronales reales del módulo `CU29`:

- `POST /train/demand` — `DEMAND_MLP`: MLP regresor (`9 → 16 → 8 → 1`) con validación temporal, comparación contra líneas base y matriz de reabastecimiento real.
- `POST /train/customers` — `CUSTOMER_AE`: Autoencoder simétrico (`8 → 6 → 2 → 6 → 8`) + `KMeans(k-means++)` sobre espacio latente 2D.
- `POST /train/anomalies` — `ANOMALY_AE`: Autoencoder simétrico (`8 → 6 → 2 → 6 → 8`, `RobustScaler + SmoothL1Loss`) con umbral `p95`.
- `GET /health` — Verificación de estado.

## Arranque local (con `uv`)

```bash
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python --index-url https://download.pytorch.org/whl/cpu "torch>=2.4.0,<3.0.0"
uv pip install --python .venv/bin/python fastapi uvicorn pydantic numpy scikit-learn pytest httpx
.venv/bin/python -m pytest -v
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## Variables de entorno

Copiar `.env.example` a `.env`:

- `ML_SERVICE_TOKEN`: secreto compartido con el backend NestJS (header `X-ML-Service-Token`).
- `ML_ENVIRONMENT`: `production` (exige `ML_SERVICE_TOKEN`) o `development`.

## Docker (Azure Container Apps / App Service)

```bash
docker build -t fashionstore-ml-service .
docker run -p 8000:8000 -e ML_SERVICE_TOKEN="tu-secreto" -e ML_ENVIRONMENT=production fashionstore-ml-service
```
