from __future__ import annotations

from datetime import datetime, timedelta, timezone
import math
from typing import Any

import numpy as np
import torch
from torch import nn

from app.schemas import DemandTrainRequest, ModelTrainingResponse


class DemandMlpNet(nn.Module):
    """Perceptrón Multicapa compacto para pronóstico semanal de demanda con datos retail."""

    def __init__(self, in_features: int, hidden_1: int = 16, hidden_2: int = 8) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(in_features, hidden_1),
            nn.LeakyReLU(0.1),
            nn.Linear(hidden_1, hidden_2),
            nn.LeakyReLU(0.1),
            nn.Linear(hidden_2, 1),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


def _parse_iso_dt(raw: str) -> datetime:
    cleaned = raw.replace("Z", "+00:00")
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _week_start(dt: datetime) -> datetime:
    monday = dt - timedelta(days=dt.weekday())
    return datetime(monday.year, monday.month, monday.day, tzinfo=timezone.utc)


def _regression_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    diff = y_true - y_pred
    mae = float(np.mean(np.abs(diff)))
    rmse = float(np.sqrt(np.mean(diff ** 2)))
    non_zero = y_true > 0
    mape = float(np.mean(np.abs(diff[non_zero] / y_true[non_zero])) * 100.0) if np.any(non_zero) else 0.0
    ss_res = float(np.sum(diff ** 2))
    ss_tot = float(np.sum((y_true - np.mean(y_true)) ** 2))
    if ss_tot > 1e-9:
        r2 = float(1.0 - (ss_res / ss_tot))
    else:
        r2 = 0.0
    return {
        "mae": round(mae, 3),
        "rmse": round(rmse, 3),
        "mape": round(mape, 2),
        "r2": round(r2, 4),
    }


def _build_feature_row(
    units_window: list[float],
    week_dt: datetime,
    avg_price: float,
) -> list[float]:
    l4, l3, l2, l1 = units_window
    trend = (l1 - l4) / 3.0
    rolling_mean = (l4 + l3 + l2 + l1) / 4.0
    iso_week = week_dt.isocalendar().week
    angle = (2.0 * math.pi * iso_week) / 52.0
    return [l4, l3, l2, l1, trend, rolling_mean, math.sin(angle), math.cos(angle), avg_price]


def train_demand_mlp(req: DemandTrainRequest) -> ModelTrainingResponse:
    torch.manual_seed(req.seed)
    np.random.seed(req.seed)

    if len(req.sales) < 5:
        return ModelTrainingResponse(
            model_type="DEMAND_MLP",
            status="INSUFFICIENT_DATA",
            reason="Se requieren al menos 5 ventas válidas y 10 semanas de historial para entrenar la red neuronal de demanda.",
            min_required=10,
            sample_count=len(req.sales),
        )

    parsed_sales = []
    for s in req.sales:
        try:
            dt = _parse_iso_dt(s.fecha_venta)
            parsed_sales.append((dt, int(s.total_units), float(s.total)))
        except ValueError:
            continue

    if not parsed_sales:
        return ModelTrainingResponse(
            model_type="DEMAND_MLP",
            status="INSUFFICIENT_DATA",
            reason="No se encontraron fechas de venta válidas para construir la serie temporal.",
            min_required=10,
            sample_count=0,
        )

    parsed_sales.sort(key=lambda item: item[0])
    min_dt = parsed_sales[0][0]
    max_dt = parsed_sales[-1][0]
    start_week = _week_start(min_dt)
    end_week = _week_start(max_dt)

    # Construir todas las semanas calendario reales sin rellenar con funciones sintéticas
    weekly_buckets: list[dict[str, Any]] = []
    bucket_index: dict[str, int] = {}
    cursor = start_week
    while cursor <= end_week:
        iso_year, iso_week, _ = cursor.isocalendar()
        key = f"{iso_year}-W{iso_week:02d}"
        bucket_index[key] = len(weekly_buckets)
        weekly_buckets.append(
            {
                "key": key,
                "weekLabel": f"S{iso_week:02d}/{str(iso_year)[-2:]}",
                "dt": cursor,
                "actualUnits": 0.0,
                "actualRevenue": 0.0,
            }
        )
        cursor += timedelta(days=7)

    for dt, units, revenue in parsed_sales:
        ws = _week_start(dt)
        iso_year, iso_week, _ = ws.isocalendar()
        key = f"{iso_year}-W{iso_week:02d}"
        idx = bucket_index.get(key)
        if idx is not None:
            weekly_buckets[idx]["actualUnits"] += max(0, units)
            weekly_buckets[idx]["actualRevenue"] += max(0.0, revenue)

    if len(weekly_buckets) < 10:
        return ModelTrainingResponse(
            model_type="DEMAND_MLP",
            status="INSUFFICIENT_DATA",
            reason=(
                f"El historial cubre {len(weekly_buckets)} semana(s). "
                "Se necesitan al menos 10 semanas reales para separar entrenamiento y validación temporal."
            ),
            min_required=10,
            data_from=min_dt.date().isoformat(),
            data_to=max_dt.date().isoformat(),
            sample_count=len(weekly_buckets),
        )

    total_rev = sum(b["actualRevenue"] for b in weekly_buckets)
    total_units = sum(b["actualUnits"] for b in weekly_buckets)
    global_avg_price = (total_rev / total_units) if total_units > 0 else 0.0

    # Ventanas supervisadas reales (4 semanas previas -> siguiente semana)
    x_rows: list[list[float]] = []
    y_rows: list[float] = []
    naive_preds: list[float] = []
    ma4_preds: list[float] = []
    row_labels: list[str] = []

    for i in range(4, len(weekly_buckets)):
        win = [weekly_buckets[j]["actualUnits"] for j in range(i - 4, i)]
        win_rev = sum(weekly_buckets[j]["actualRevenue"] for j in range(i - 4, i))
        win_u = sum(win)
        win_price = (win_rev / win_u) if win_u > 0 else global_avg_price
        x_rows.append(_build_feature_row(win, weekly_buckets[i]["dt"], win_price))
        y_rows.append(float(weekly_buckets[i]["actualUnits"]))
        naive_preds.append(float(win[-1]))
        ma4_preds.append(float(sum(win) / 4.0))
        row_labels.append(weekly_buckets[i]["weekLabel"])

    x_np = np.array(x_rows, dtype=np.float32)
    y_np = np.array(y_rows, dtype=np.float32).reshape(-1, 1)

    n_samples = len(x_np)
    val_size = max(2, min(6, int(round(n_samples * 0.25))))
    split_idx = n_samples - val_size

    x_train_raw, x_val_raw = x_np[:split_idx], x_np[split_idx:]
    y_train_raw, y_val_raw = y_np[:split_idx], y_np[split_idx:]

    # Normalización ajustada SOLO en train (cero fuga de datos hacia validación)
    x_mean = x_train_raw.mean(axis=0)
    x_std = x_train_raw.std(axis=0)
    x_std[x_std < 1e-6] = 1.0

    y_mean = float(y_train_raw.mean())
    y_std = float(y_train_raw.std())
    if y_std < 1e-6:
        y_std = 1.0

    x_train = torch.tensor((x_train_raw - x_mean) / x_std, dtype=torch.float32)
    y_train = torch.tensor((y_train_raw - y_mean) / y_std, dtype=torch.float32)
    x_val = torch.tensor((x_val_raw - x_mean) / x_std, dtype=torch.float32)
    y_val = torch.tensor((y_val_raw - y_mean) / y_std, dtype=torch.float32)

    model = DemandMlpNet(in_features=x_np.shape[1], hidden_1=16, hidden_2=8)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.025, weight_decay=1e-2)
    criterion = nn.MSELoss()

    best_val_loss = float("inf")
    best_state = {k: v.clone() for k, v in model.state_dict().items()}
    best_epoch = 0
    patience = 35
    no_improve = 0
    learning_curve: list[dict[str, Any]] = []

    for epoch in range(1, req.epochs + 1):
        model.train()
        optimizer.zero_grad()
        pred_train = model(x_train)
        train_loss = criterion(pred_train, y_train)
        train_loss.backward()
        optimizer.step()

        model.eval()
        with torch.no_grad():
            pred_val = model(x_val)
            val_loss = float(criterion(pred_val, y_val).item())

        t_loss_val = float(train_loss.item())
        if epoch == 1 or epoch % 5 == 0 or epoch == req.epochs:
            learning_curve.append(
                {
                    "epoch": epoch,
                    "trainLoss": round(t_loss_val, 4),
                    "valLoss": round(val_loss, 4),
                }
            )

        if val_loss < best_val_loss - 1e-5:
            best_val_loss = val_loss
            best_epoch = epoch
            best_state = {k: v.clone() for k, v in model.state_dict().items()}
            no_improve = 0
        else:
            no_improve += 1
            if no_improve >= patience and epoch >= 40:
                break

    model.load_state_dict(best_state)
    model.eval()
    with torch.no_grad():
        val_pred_norm = model(x_val).numpy().reshape(-1)
    y_val_true = y_val_raw.reshape(-1)
    y_val_pred = np.maximum(0.0, val_pred_norm * y_std + y_mean)

    mlp_metrics = _regression_metrics(y_val_true, y_val_pred)
    naive_metrics = _regression_metrics(y_val_true, np.array(naive_preds[split_idx:], dtype=np.float32))
    ma4_metrics = _regression_metrics(y_val_true, np.array(ma4_preds[split_idx:], dtype=np.float32))

    # Determinar modelo ganador en validación temporal (por menor MAE)
    candidates = [
        ("MLP PyTorch", mlp_metrics["mae"]),
        ("Media Móvil (4 sem)", ma4_metrics["mae"]),
        ("Naïve (sem anterior)", naive_metrics["mae"]),
    ]
    winner = min(candidates, key=lambda c: c[1])[0]

    # Pronóstico recursivo a N semanas usando las últimas 4 semanas reales
    current_win = [float(b["actualUnits"]) for b in weekly_buckets[-4:]]
    last_dt = weekly_buckets[-1]["dt"]
    forecast_weeks: list[dict[str, Any]] = []
    margin = max(1.0, round(1.96 * mlp_metrics["rmse"], 1))

    for step in range(1, req.horizon_weeks + 1):
        target_dt = last_dt + timedelta(days=7 * step)
        feat = np.array(
            [_build_feature_row(current_win, target_dt, global_avg_price)],
            dtype=np.float32,
        )
        feat_norm = torch.tensor((feat - x_mean) / x_std, dtype=torch.float32)
        with torch.no_grad():
            pred_norm = float(model(feat_norm).item())
        predicted = max(0, int(round(pred_norm * y_std + y_mean)))
        iso_year, iso_week, _ = target_dt.isocalendar()
        forecast_weeks.append(
            {
                "weekLabel": f"S{iso_week:02d}/{str(iso_year)[-2:]}",
                "predictedUnits": predicted,
                "confidenceLower": max(0, int(round(predicted - margin))),
                "confidenceUpper": int(round(predicted + margin)),
                "predictedRevenue": round(predicted * global_avg_price, 2),
            }
        )
        current_win = current_win[1:] + [float(predicted)]

    validation_series = [
        {
            "weekLabel": row_labels[split_idx + i],
            "actual": round(float(y_val_true[i]), 1),
            "predicted": round(float(y_val_pred[i]), 1),
            "movingAvg": round(float(ma4_preds[split_idx + i]), 1),
        }
        for i in range(len(y_val_true))
    ]

    # Matriz de reabastecimiento 100% basada en rotación real por variante y sucursal
    replenishment_alerts: list[dict[str, Any]] = []
    for item in req.variant_inventory:
        span_days = max(1, int(item.span_days))
        daily_demand = float(item.units_sold) / span_days
        stock = max(0, int(item.stock_actual))
        min_stock = max(0, int(item.stock_minimo))

        if daily_demand > 0:
            coverage_days = round(stock / daily_demand, 1)
            if coverage_days < 7 or stock <= min_stock:
                urgencia = "CRITICO"
                suggested = max(0, int(math.ceil(max(min_stock, 21 * daily_demand) - stock)))
            elif coverage_days < 14:
                urgencia = "RECOMENDADO"
                suggested = max(0, int(math.ceil(21 * daily_demand - stock)))
            elif coverage_days > 60:
                urgencia = "SOBRESTOCK"
                suggested = 0
            else:
                urgencia = "OPTIMO"
                suggested = 0
        else:
            coverage_days = 999.0 if stock > 0 else 0.0
            if stock <= min_stock:
                urgencia = "CRITICO"
                suggested = max(0, min_stock - stock)
            else:
                urgencia = "OPTIMO"
                suggested = 0

        replenishment_alerts.append(
            {
                "id_producto": item.id_producto,
                "productoNombre": item.producto_nombre,
                "sku": item.sku,
                "sucursalNombre": item.sucursal_nombre,
                "stockActual": stock,
                "stockMinimo": min_stock,
                "unidadesVendidasPeriodo": int(item.units_sold),
                "demandaDiariaEstimada": round(daily_demand, 2),
                "diasCobertura": coverage_days,
                "urgencia": urgencia,
                "unidadesSugeridasReorden": suggested,
            }
        )

    replenishment_alerts.sort(
        key=lambda r: (
            0 if r["urgencia"] == "CRITICO" else 1 if r["urgencia"] == "RECOMENDADO" else 2,
            r["diasCobertura"],
        )
    )

    historical_weeks = [
        {
            "weekLabel": b["weekLabel"],
            "actualUnits": int(round(b["actualUnits"])),
            "actualRevenue": round(b["actualRevenue"], 2),
        }
        for b in weekly_buckets
    ]

    criticos = sum(1 for r in replenishment_alerts if r["urgencia"] == "CRITICO")
    recomendados = sum(1 for r in replenishment_alerts if r["urgencia"] == "RECOMENDADO")
    avg_forecast = round(sum(f["predictedUnits"] for f in forecast_weeks) / len(forecast_weeks), 1)
    first_fc = forecast_weeks[0]["predictedUnits"] if forecast_weeks else 0
    last_fc = forecast_weeks[-1]["predictedUnits"] if forecast_weeks else 0
    trend_pct = round(((last_fc - first_fc) / (first_fc or 1)) * 100) if first_fc > 0 else 0

    status = "OPTIMO"
    status_label = "Abastecimiento Saludable"
    verdict_title = "Demanda Proyectada sin Riesgos Críticos"
    score_pct = 90
    if criticos >= 4:
        status = "CRITICO"
        status_label = "Alerta Crítica de Stock"
        verdict_title = "Productos Clave Bajo Stock Mínimo o Cobertura Corta"
        score_pct = 48
    elif criticos > 0 or recomendados > 3:
        status = "ALERTA_OPERATIVA"
        status_label = "Atención Operativa"
        verdict_title = "Reposición Recomendada por Rotación Real"
        score_pct = 72

    executive_verdict = {
        "status": status,
        "statusLabel": status_label,
        "verdictTitle": verdict_title,
        "summary": (
            f"MLP PyTorch entrenado con {len(weekly_buckets)} semanas reales "
            f"(MAE validación: {mlp_metrics['mae']}, ganador vs líneas base: {winner}). "
            f"Proyección promedio: {avg_forecast} unidades/semana ({trend_pct:+d}% en el horizonte). "
            f"Artículos en estado crítico: {criticos}."
        ),
        "scorePercent": score_pct,
        "highlightMetric": {
            "label": "MAE Validación Temporal",
            "value": f"{mlp_metrics['mae']} unid.",
            "description": f"Ganador: {winner} (R²: {mlp_metrics['r2']})",
        },
        "keyDecisions": [
            (
                f"Priorizar reposición de los {criticos} artículos en estado CRÍTICO según rotación real."
                if criticos > 0
                else "Mantener niveles actuales de inventario sin compras extraordinarias."
            ),
            (
                "Recopilar más semanas de historial si R² < 0.25 antes de automatizar órdenes de compra."
                if mlp_metrics["r2"] < 0.25
                else f"Preparar stock para {forecast_weeks[0]['weekLabel']} (estimado: {first_fc} unidades)."
            ),
        ],
    }

    param_count = sum(p.numel() for p in model.parameters())
    metrics = {
        "modelType": "MLP PyTorch (9 → 16 → 8 → 1, LeakyReLU, Adam + L2)",
        "architecture": [x_np.shape[1], 16, 8, 1],
        "parameterCount": int(param_count),
        "epochsTrained": int(best_epoch),
        "bestValLoss": round(best_val_loss, 4),
        "mae": mlp_metrics["mae"],
        "rmse": mlp_metrics["rmse"],
        "mape": mlp_metrics["mape"],
        "r2Score": mlp_metrics["r2"],
        "mseLoss": round(best_val_loss, 4),
        "trainingSamples": int(split_idx),
        "validationSamples": int(val_size),
        "totalWeeks": len(weekly_buckets),
        "winnerModel": winner,
        "baselineComparison": [
            {"model": "MLP PyTorch (Red Neuronal)", **mlp_metrics},
            {"model": "Media Móvil (4 semanas)", **ma4_metrics},
            {"model": "Naïve (Semana anterior)", **naive_metrics},
        ],
        "seed": req.seed,
    }

    return ModelTrainingResponse(
        model_type="DEMAND_MLP",
        status="READY",
        engine="PyTorch CPU + NumPy",
        data_from=min_dt.date().isoformat(),
        data_to=max_dt.date().isoformat(),
        sample_count=len(weekly_buckets),
        metrics=metrics,
        result={
            "executiveVerdict": executive_verdict,
            "historicalWeeks": historical_weeks,
            "forecastWeeks": forecast_weeks,
            "validationSeries": validation_series,
            "learningCurve": learning_curve,
            "modelMetrics": metrics,
            "replenishmentAlerts": replenishment_alerts[:20],
        },
        weights_summary={
            "architecture": [x_np.shape[1], 16, 8, 1],
            "parameterCount": int(param_count),
            "bestEpoch": int(best_epoch),
            "xMean": [round(float(v), 5) for v in x_mean],
            "xStd": [round(float(v), 5) for v in x_std],
            "yMean": round(y_mean, 5),
            "yStd": round(y_std, 5),
        },
    )
