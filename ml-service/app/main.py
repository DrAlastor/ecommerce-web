import hmac
import os
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException, status

from app.models.anomaly_ae import train_anomaly_autoencoder
from app.models.customer_ae import train_customer_autoencoder
from app.models.demand_mlp import train_demand_mlp
from app.schemas import (
    AnomalyTrainRequest,
    CustomerTrainRequest,
    DemandTrainRequest,
    ModelTrainingResponse,
)

app = FastAPI(
    title="FashionStore Neural Analytics Service",
    version="1.0.0",
    description="Microservicio de redes neuronales reales (PyTorch CPU + scikit-learn) aislado por tenant.",
)


def verify_service_token(x_ml_service_token: Optional[str] = Header(default=None)) -> None:
    expected = (os.getenv("ML_SERVICE_TOKEN") or "").strip()
    env = (os.getenv("ML_ENVIRONMENT") or "development").lower()
    if not expected:
        if env == "production":
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="ML_SERVICE_TOKEN no configurado en producción.",
            )
        return
    if not x_ml_service_token or not hmac.compare_digest(x_ml_service_token, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de servicio ML inválido.",
        )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "engine": "PyTorch CPU + scikit-learn"}


@app.post(
    "/train/demand",
    response_model=ModelTrainingResponse,
    dependencies=[Depends(verify_service_token)],
)
def train_demand(req: DemandTrainRequest) -> ModelTrainingResponse:
    return train_demand_mlp(req)


@app.post(
    "/train/customers",
    response_model=ModelTrainingResponse,
    dependencies=[Depends(verify_service_token)],
)
def train_customers(req: CustomerTrainRequest) -> ModelTrainingResponse:
    return train_customer_autoencoder(req)


@app.post(
    "/train/anomalies",
    response_model=ModelTrainingResponse,
    dependencies=[Depends(verify_service_token)],
)
def train_anomalies(req: AnomalyTrainRequest) -> ModelTrainingResponse:
    return train_anomaly_autoencoder(req)
