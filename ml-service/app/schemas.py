from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class SaleRecordIn(BaseModel):
    id_venta: int
    codigo_factura: Optional[str] = None
    fecha_venta: str
    subtotal: float = 0.0
    descuento: float = 0.0
    total: float = 0.0
    total_units: int = 0
    tipo_venta: str = "presencial"
    id_cliente: Optional[int] = None
    cliente_nombre: Optional[str] = None


class VariantSaleRecordIn(BaseModel):
    id_producto_variante: int
    id_producto: int
    producto_nombre: str
    sku: str
    id_sucursal: int
    sucursal_nombre: str
    stock_actual: int = 0
    stock_minimo: int = 0
    units_sold: int = 0
    span_days: int = 30


class CustomerFeatureIn(BaseModel):
    id_cliente: int
    nombre_completo: str
    email: str = ""
    telefono: str = ""
    puntos_fidelidad: int = 0
    recency_days: float = 0.0
    frequency_count: int = 0
    monetary_total: float = 0.0
    avg_ticket: float = 0.0
    distinct_categories: int = 0
    digital_ratio: float = 0.0
    total_units: int = 0
    reservations_count: int = 0


class DemandTrainRequest(BaseModel):
    tenant_id: str = Field(min_length=1, max_length=64)
    sales: list[SaleRecordIn] = Field(default_factory=list, max_length=25000)
    variant_inventory: list[VariantSaleRecordIn] = Field(default_factory=list, max_length=5000)
    horizon_weeks: int = Field(default=4, ge=1, le=8)
    epochs: int = Field(default=220, ge=20, le=600)
    seed: int = 42


class CustomerTrainRequest(BaseModel):
    tenant_id: str = Field(min_length=1, max_length=64)
    customers: list[CustomerFeatureIn] = Field(default_factory=list, max_length=10000)
    max_clusters: int = Field(default=4, ge=2, le=6)
    epochs: int = Field(default=220, ge=20, le=600)
    seed: int = 42


class AnomalyTrainRequest(BaseModel):
    tenant_id: str = Field(min_length=1, max_length=64)
    sales: list[SaleRecordIn] = Field(default_factory=list, max_length=25000)
    threshold_percentile: float = Field(default=95.0, ge=80.0, le=99.5)
    epochs: int = Field(default=200, ge=20, le=600)
    seed: int = 42


class ModelTrainingResponse(BaseModel):
    model_type: Literal["DEMAND_MLP", "CUSTOMER_AE", "ANOMALY_AE"]
    status: Literal["READY", "INSUFFICIENT_DATA"]
    reason: Optional[str] = None
    min_required: Optional[int] = None
    engine: str = "PyTorch CPU + scikit-learn"
    data_from: Optional[str] = None
    data_to: Optional[str] = None
    sample_count: int = 0
    metrics: dict[str, Any] = Field(default_factory=dict)
    result: dict[str, Any] = Field(default_factory=dict)
    weights_summary: dict[str, Any] = Field(default_factory=dict)
