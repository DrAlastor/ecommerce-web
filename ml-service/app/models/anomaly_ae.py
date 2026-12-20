from __future__ import annotations

from datetime import datetime, timezone
import math
from typing import Any

import numpy as np
from sklearn.preprocessing import RobustScaler
import torch
from torch import nn

from app.schemas import AnomalyTrainRequest, ModelTrainingResponse

FEATURE_NAMES = [
    "Subtotal",
    "Proporción de descuento",
    "Total neto",
    "Unidades en la venta",
    "Precio unitario promedio",
    "Canal digital",
    "Hora (ciclo seno)",
    "Hora (ciclo coseno)",
]


class AnomalyAutoencoder(nn.Module):
    """Autoencoder simétrico (8 -> 6 -> 3 -> 6 -> 8) para detectar transacciones atípicas."""

    def __init__(self, in_features: int = 8, latent_dim: int = 3) -> None:
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Linear(in_features, 6),
            nn.LeakyReLU(0.1),
            nn.Linear(6, latent_dim),
        )
        self.decoder = nn.Sequential(
            nn.Linear(latent_dim, 6),
            nn.LeakyReLU(0.1),
            nn.Linear(6, in_features),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.decoder(self.encoder(x))


def _parse_hour(raw: str) -> float:
    cleaned = raw.replace("Z", "+00:00")
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return float(dt.hour) + float(dt.minute) / 60.0


def train_anomaly_autoencoder(req: AnomalyTrainRequest) -> ModelTrainingResponse:
    torch.manual_seed(req.seed)
    np.random.seed(req.seed)

    if len(req.sales) < 12:
        return ModelTrainingResponse(
            model_type="ANOMALY_AE",
            status="INSUFFICIENT_DATA",
            reason=(
                f"Se encontraron {len(req.sales)} venta(s) válida(s). "
                "Se requieren al menos 12 ventas reales para modelar el comportamiento normal y detectar anomalías."
            ),
            min_required=12,
            sample_count=len(req.sales),
        )

    rows = []
    valid_sales = []
    dates: list[str] = []
    for s in req.sales:
        subtotal = max(0.0, float(s.subtotal))
        discount = max(0.0, float(s.descuento))
        total = max(0.0, float(s.total))
        units = max(0, int(s.total_units))
        disc_ratio = (discount / subtotal) if subtotal > 0 else 0.0
        avg_unit_price = (subtotal / units) if units > 0 else subtotal
        is_digital = 1.0 if s.tipo_venta.lower() == "digital" else 0.0
        try:
            hour = _parse_hour(s.fecha_venta)
            dates.append(s.fecha_venta[:10])
        except ValueError:
            hour = 12.0
        angle = (2.0 * math.pi * hour) / 24.0
        rows.append(
            [
                math.log1p(subtotal),
                min(1.0, disc_ratio),
                math.log1p(total),
                math.log1p(units),
                math.log1p(avg_unit_price),
                is_digital,
                math.sin(angle),
                math.cos(angle),
            ]
        )
        valid_sales.append(
            {
                "sale": s,
                "disc_ratio": disc_ratio,
                "avg_unit_price": avg_unit_price,
            }
        )

    raw_np = np.array(rows, dtype=np.float32)
    scaler = RobustScaler()
    x_scaled = scaler.fit_transform(raw_np).astype(np.float32)
    # Limitar extremos solo al entrenar para que un outlier no secuestre los pesos del autoencoder
    x_train_clipped = np.clip(x_scaled, -5.0, 5.0).astype(np.float32)
    x_eval_tensor = torch.tensor(x_scaled, dtype=torch.float32)
    x_train_tensor = torch.tensor(x_train_clipped, dtype=torch.float32)

    model = AnomalyAutoencoder(in_features=raw_np.shape[1], latent_dim=2)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.02, weight_decay=5e-3)
    criterion = nn.SmoothL1Loss(beta=0.5)

    learning_curve: list[dict[str, Any]] = []
    final_loss = 0.0
    for epoch in range(1, req.epochs + 1):
        model.train()
        optimizer.zero_grad()
        recon = model(x_train_tensor)
        loss = criterion(recon, x_train_tensor)
        loss.backward()
        optimizer.step()
        final_loss = float(loss.item())
        if epoch == 1 or epoch % 10 == 0 or epoch == req.epochs:
            learning_curve.append({"epoch": epoch, "loss": round(final_loss, 4)})

    model.eval()
    with torch.no_grad():
        recon_np = model(x_eval_tensor).numpy()

    sq_errors = (x_scaled - recon_np) ** 2
    per_sale_mse = sq_errors.mean(axis=1)
    threshold = float(np.percentile(per_sale_mse, req.threshold_percentile))
    mean_total = float(np.mean([v["sale"].total for v in valid_sales])) or 1.0

    distribution: list[dict[str, Any]] = []
    flagged: list[dict[str, Any]] = []

    for i, item in enumerate(valid_sales):
        mse = float(per_sale_mse[i])
        s = item["sale"]
        is_anomaly = mse >= threshold and mse > 0.01

        distribution.append(
            {
                "id_venta": s.id_venta,
                "codigo": s.codigo_factura or f"FAC-{s.id_venta}",
                "fecha": s.fecha_venta[:10],
                "total": round(float(s.total), 2),
                "score": round(mse, 4),
                "isAnomaly": is_anomaly,
            }
        )

        if is_anomaly:
            top_indices = np.argsort(sq_errors[i])[::-1][:2]
            reasons = []
            for idx in top_indices:
                if sq_errors[i, idx] > 0.05:
                    fname = FEATURE_NAMES[int(idx)]
                    if int(idx) == 2 and mean_total > 0:
                        ratio = s.total / mean_total
                        reasons.append(f"{fname}: Bs. {s.total:.2f} ({ratio:.1f}x vs promedio)")
                    elif int(idx) == 1:
                        reasons.append(f"{fname}: {item['disc_ratio'] * 100:.1f}%")
                    elif int(idx) == 3:
                        reasons.append(f"{fname}: {s.total_units} unid.")
                    else:
                        reasons.append(f"Patrón atípico en {fname.lower()}")
            if not reasons:
                reasons.append("Error global de reconstrucción por encima del umbral p95")

            severity = "ALTA" if mse >= threshold * 1.6 else "MEDIA"
            flagged.append(
                {
                    "id_venta": s.id_venta,
                    "codigoFactura": s.codigo_factura or f"FAC-{s.id_venta}",
                    "fechaVenta": s.fecha_venta[:10],
                    "tipoVenta": s.tipo_venta,
                    "clienteNombre": s.cliente_nombre or "Cliente no especificado",
                    "total": round(float(s.total), 2),
                    "descuento": round(float(s.descuento), 2),
                    "unidades": int(s.total_units),
                    "anomalyScore": round(mse, 4),
                    "threshold": round(threshold, 4),
                    "severity": severity,
                    "reasons": reasons,
                }
            )

    flagged.sort(key=lambda r: r["anomalyScore"], reverse=True)
    distribution.sort(key=lambda d: d["fecha"])

    dates.sort()
    param_count = sum(p.numel() for p in model.parameters())
    status = "ALERTA_OPERATIVA" if len(flagged) > 0 else "OPTIMO"
    verdict = {
        "status": status,
        "statusLabel": f"{len(flagged)} atípicas" if flagged else "Operación Normal",
        "verdictTitle": (
            "Se Detectaron Ventas con Patrón Inusual para Revisión"
            if flagged
            else "Sin Transacciones Fuera de Rango Detectadas"
        ),
        "summary": (
            f"Autoencoder PyTorch (8→6→2→6→8, RobustScaler + SmoothL1) evaluó {len(valid_sales)} ventas reales con umbral "
            f"percentil {req.threshold_percentile:.0f} (MSE ≥ {threshold:.4f}). "
            f"Transacciones marcadas para revisión: {len(flagged)}."
        ),
        "scorePercent": max(55, 96 - min(35, len(flagged) * 5)),
        "highlightMetric": {
            "label": "Umbral MSE (p95)",
            "value": f"{threshold:.4f}",
            "description": f"{len(flagged)} de {len(valid_sales)} ventas marcadas",
        },
        "keyDecisions": [
            (
                "Auditar descuentos aplicados, precios unitarios y canal en las ventas con severidad ALTA."
                if flagged
                else "Mantener monitoreo periódico tras cada cierre semanal."
            ),
            "Recordatorio: una anomalía estadística indica un dato inusual, no necesariamente fraude.",
        ],
    }

    metrics = {
        "modelType": "Autoencoder PyTorch (8 → 6 → 2 → 6 → 8, RobustScaler + SmoothL1)",
        "architecture": [8, 6, 2, 6, 8],
        "parameterCount": int(param_count),
        "epochsTrained": req.epochs,
        "reconstructionMse": round(final_loss, 4),
        "thresholdPercentile": req.threshold_percentile,
        "thresholdValue": round(threshold, 4),
        "totalSalesAnalyzed": len(valid_sales),
        "anomaliesDetected": len(flagged),
        "seed": req.seed,
    }

    return ModelTrainingResponse(
        model_type="ANOMALY_AE",
        status="READY",
        engine="PyTorch CPU + NumPy",
        data_from=dates[0] if dates else None,
        data_to=dates[-1] if dates else None,
        sample_count=len(valid_sales),
        metrics=metrics,
        result={
            "executiveVerdict": verdict,
            "summary": {
                "totalSalesAnalyzed": len(valid_sales),
                "anomaliesDetected": len(flagged),
                "threshold": round(threshold, 4),
                "thresholdPercentile": req.threshold_percentile,
                "reconstructionMse": round(final_loss, 4),
            },
            "learningCurve": learning_curve,
            "distribution": distribution[-80:],
            "anomalies": flagged[:25],
        },
        weights_summary={
            "architecture": [8, 6, 2, 6, 8],
            "parameterCount": int(param_count),
            "finalLoss": round(final_loss, 5),
        },
    )
