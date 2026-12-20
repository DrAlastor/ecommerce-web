from __future__ import annotations

import math
from typing import Any

import numpy as np
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler
import torch
from torch import nn

from app.schemas import CustomerTrainRequest, ModelTrainingResponse


class CustomerAutoencoder(nn.Module):
    """Autoencoder simétrico (8 -> 6 -> 2 -> 6 -> 8) para compresión latente de clientes."""

    def __init__(self, in_features: int = 8, latent_dim: int = 2) -> None:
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

    def forward(self, x: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        z = self.encoder(x)
        recon = self.decoder(z)
        return recon, z


def _label_clusters(cluster_stats: list[dict[str, Any]]) -> dict[int, dict[str, str]]:
    """Etiqueta dinámicamente cada cluster según sus centroides reales (nunca por índice fijo)."""
    meta: dict[int, dict[str, str]] = {}
    remaining = list(cluster_stats)

    if not remaining:
        return meta

    # 1. VIP: mayor puntuación combinada (alta frecuencia + alto monto + baja recencia)
    max_m = max(c["monetary"] for c in remaining) or 1.0
    max_f = max(c["frequency"] for c in remaining) or 1.0
    max_r = max(c["recency"] for c in remaining) or 1.0

    def vip_score(c: dict[str, Any]) -> float:
        return (c["monetary"] / max_m) * 0.45 + (c["frequency"] / max_f) * 0.35 + (1 - c["recency"] / max_r) * 0.20

    vip = max(remaining, key=vip_score)
    meta[vip["clusterId"]] = {
        "label": "Clientes VIP (Alto Valor)",
        "description": "Mayor combinación de gasto acumulado, frecuencia y compras recientes.",
        "color": "#8C5E35",
        "strategicAction": "Atención prioritaria, acceso anticipado a colecciones y beneficios exclusivos.",
    }
    remaining.remove(vip)

    # 2. En riesgo de abandono: mayor recencia promedio entre los restantes
    if remaining:
        churn = max(remaining, key=lambda c: c["recency"])
        meta[churn["clusterId"]] = {
            "label": "En Riesgo de Abandono",
            "description": "Clientes reales con mayor tiempo transcurrido desde su última compra.",
            "color": "#C2410C",
            "strategicAction": "Campaña de reactivación dirigida con incentivo de recompra.",
        }
        remaining.remove(churn)

    # 3. Leales / Potenciales: mayor frecuencia o monto entre los que quedan
    if remaining:
        loyal = max(remaining, key=lambda c: c["frequency"] + (c["monetary"] / max_m))
        meta[loyal["clusterId"]] = {
            "label": "Leales y Potenciales",
            "description": "Compradores con actividad constante y margen para aumentar ticket promedio.",
            "color": "#2A7B5B",
            "strategicAction": "Venta cruzada de categorías complementarias y programa de puntos.",
        }
        remaining.remove(loyal)

    # 4. Ocasionales / Nuevos
    for c in remaining:
        meta[c["clusterId"]] = {
            "label": "Nuevos u Ocasionales",
            "description": "Menor volumen histórico o incorporación reciente a la tienda.",
            "color": "#2E5B88",
            "strategicAction": "Secuencia de bienvenida y cupón para incentivar segunda compra.",
        }
    return meta


def train_customer_autoencoder(req: CustomerTrainRequest) -> ModelTrainingResponse:
    torch.manual_seed(req.seed)
    np.random.seed(req.seed)

    buyers = [c for c in req.customers if c.frequency_count > 0 and c.monetary_total > 0]
    non_buyers_count = len(req.customers) - len(buyers)

    if len(buyers) < 4:
        return ModelTrainingResponse(
            model_type="CUSTOMER_AE",
            status="INSUFFICIENT_DATA",
            reason=(
                f"Se encontraron {len(buyers)} comprador(es) real(es) "
                f"({non_buyers_count} cliente(s) sin compras). "
                "Se requieren al menos 4 clientes con compras reales para entrenar el Autoencoder y segmentar."
            ),
            min_required=4,
            sample_count=len(buyers),
            result={"nonBuyersCount": non_buyers_count},
        )

    raw_features = np.array(
        [
            [
                math.log1p(max(0.0, c.recency_days)),
                math.log1p(max(0, c.frequency_count)),
                math.log1p(max(0.0, c.monetary_total)),
                math.log1p(max(0.0, c.avg_ticket)),
                float(max(0, c.distinct_categories)),
                min(1.0, max(0.0, float(c.digital_ratio))),
                math.log1p(max(0, c.total_units)),
                math.log1p(max(0, c.reservations_count)),
            ]
            for c in buyers
        ],
        dtype=np.float32,
    )

    scaler = StandardScaler()
    x_scaled = scaler.fit_transform(raw_features).astype(np.float32)
    x_tensor = torch.tensor(x_scaled, dtype=torch.float32)

    model = CustomerAutoencoder(in_features=raw_features.shape[1], latent_dim=2)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.025, weight_decay=1e-3)
    criterion = nn.MSELoss()

    learning_curve: list[dict[str, Any]] = []
    final_loss = 0.0
    for epoch in range(1, req.epochs + 1):
        model.train()
        optimizer.zero_grad()
        recon, _ = model(x_tensor)
        loss = criterion(recon, x_tensor)
        loss.backward()
        optimizer.step()
        final_loss = float(loss.item())
        if epoch == 1 or epoch % 10 == 0 or epoch == req.epochs:
            learning_curve.append({"epoch": epoch, "loss": round(final_loss, 4)})

    model.eval()
    with torch.no_grad():
        recon_np, latent_np = model(x_tensor)
        latent_2d = latent_np.numpy()
        recon_mse = float(criterion(recon_np, x_tensor).item())

    # K adaptativo realista según la cantidad de compradores únicos
    k = min(req.max_clusters, max(2, len(buyers) // 2))
    # Evitar k >= n_samples cuando los embeddings se repiten
    unique_points = len(np.unique(np.round(latent_2d, 4), axis=0))
    k = max(2, min(k, unique_points)) if unique_points >= 2 else 1

    if k >= 2:
        km = KMeans(n_clusters=k, init="k-means++", n_init=20, random_state=req.seed)
        labels = km.fit_predict(latent_2d)
        inertia = float(km.inertia_)
        distinct_labels = len(set(labels.tolist()))
        if 2 <= distinct_labels < len(buyers):
            silhouette = float(silhouette_score(latent_2d, labels))
        else:
            silhouette = 0.0
    else:
        labels = np.zeros(len(buyers), dtype=int)
        inertia = 0.0
        silhouette = 0.0

    cluster_stats = []
    for cid in range(k):
        idxs = [i for i, lbl in enumerate(labels) if lbl == cid]
        if not idxs:
            continue
        cluster_stats.append(
            {
                "clusterId": cid,
                "recency": sum(buyers[i].recency_days for i in idxs) / len(idxs),
                "frequency": sum(buyers[i].frequency_count for i in idxs) / len(idxs),
                "monetary": sum(buyers[i].monetary_total for i in idxs) / len(idxs),
                "count": len(idxs),
            }
        )

    label_map = _label_clusters(cluster_stats)

    client_segments = []
    for i, c in enumerate(buyers):
        cid = int(labels[i])
        meta = label_map[cid]
        client_segments.append(
            {
                "id_cliente": c.id_cliente,
                "nombreCompleto": c.nombre_completo,
                "email": c.email,
                "telefono": c.telefono,
                "recencyDays": int(round(c.recency_days)),
                "frequencyCount": int(c.frequency_count),
                "monetaryTotal": round(float(c.monetary_total), 2),
                "avgTicket": round(float(c.avg_ticket), 2),
                "distinctCategories": int(c.distinct_categories),
                "digitalRatio": round(float(c.digital_ratio) * 100, 1),
                "clusterId": cid,
                "clusterLabel": meta["label"],
                "clusterColor": meta["color"],
                "puntosFidelidad": int(c.puntos_fidelidad),
                "latentX": round(float(latent_2d[i, 0]), 4),
                "latentY": round(float(latent_2d[i, 1]), 4),
            }
        )

    clusters = []
    for stat in cluster_stats:
        cid = stat["clusterId"]
        meta = label_map[cid]
        count = stat["count"]
        clusters.append(
            {
                "clusterId": cid,
                "label": meta["label"],
                "description": meta["description"],
                "color": meta["color"],
                "strategicAction": meta["strategicAction"],
                "clientCount": count,
                "percentage": round((count / len(buyers)) * 100.0, 1),
                "centroid": {
                    "recencyDays": int(round(stat["recency"])),
                    "frequencyCount": round(stat["frequency"], 1),
                    "monetaryTotal": round(stat["monetary"], 2),
                },
            }
        )

    churn_cluster_ids = {cid for cid, m in label_map.items() if "Riesgo" in m["label"]}
    churn_clients = [
        {
            "id_cliente": c["id_cliente"],
            "nombreCompleto": c["nombreCompleto"],
            "email": c["email"],
            "telefono": c["telefono"],
            "diasSinCompra": c["recencyDays"],
            "gastoHistorico": c["monetaryTotal"],
            "comprasTotales": c["frequencyCount"],
            "accionRecomendada": "Contactar con oferta personalizada de reactivación",
        }
        for c in client_segments
        if c["clusterId"] in churn_cluster_ids or c["recencyDays"] > 60
    ]
    churn_clients.sort(key=lambda c: c["gastoHistorico"], reverse=True)

    churn_rev = round(sum(c["gastoHistorico"] for c in churn_clients), 2)
    vip_cluster = next((cl for cl in clusters if "VIP" in cl["label"]), None)
    vip_pct = vip_cluster["percentage"] if vip_cluster else 0.0

    status = "OPTIMO"
    status_label = "Segmentación Saludable"
    verdict_title = "Cartera Real Segmentada en Espacio Latente 2D"
    score_pct = min(98, max(50, int(round((silhouette + 1) * 45))))
    if len(churn_clients) >= 3:
        status = "ALERTA_OPERATIVA"
        status_label = "Atención de Retención"
        verdict_title = "Clientes Reales con Riesgo de Inactividad"
        score_pct = max(45, score_pct - 15)

    executive_verdict = {
        "status": status,
        "statusLabel": status_label,
        "verdictTitle": verdict_title,
        "summary": (
            f"Autoencoder PyTorch (8→6→2→6→8) + K-Means++ (k={k}) entrenado sobre {len(buyers)} compradores reales "
            f"(clientes sin compras excluidos: {non_buyers_count}). "
            f"Silhouette: {round(silhouette, 3)}, MSE reconstrucción: {round(recon_mse, 4)}. "
            f"VIP representa {vip_pct}% del total; {len(churn_clients)} cuenta(s) en riesgo."
        ),
        "scorePercent": score_pct,
        "highlightMetric": {
            "label": "Silhouette Real (K-Means++)",
            "value": f"{round(silhouette, 3)}",
            "description": f"MSE Autoencoder: {round(recon_mse, 4)} | Inercia: {round(inertia, 2)}",
        },
        "keyDecisions": [
            (
                f"Ejecutar retención para {len(churn_clients)} cliente(s) con capital histórico de Bs. {churn_rev:,.2f}."
                if churn_clients
                else "Mantener fidelización activa en clientes recurrentes."
            ),
            (
                f"Convertir a primera compra a los {non_buyers_count} cliente(s) registrados sin ventas."
                if non_buyers_count > 0
                else "Consolidar categorías favoritas de clientes VIP."
            ),
        ],
    }

    param_count = sum(p.numel() for p in model.parameters())
    metrics = {
        "modelType": "Autoencoder PyTorch (8 → 6 → 2 → 6 → 8) + K-Means++",
        "architecture": [8, 6, 2, 6, 8],
        "parameterCount": int(param_count),
        "epochsTrained": req.epochs,
        "reconstructionMse": round(recon_mse, 4),
        "silhouetteScore": round(silhouette, 4),
        "inertia": round(inertia, 3),
        "clustersUsed": int(k),
        "buyersAnalyzed": len(buyers),
        "nonBuyersCount": non_buyers_count,
        "seed": req.seed,
    }

    return ModelTrainingResponse(
        model_type="CUSTOMER_AE",
        status="READY",
        engine="PyTorch CPU + scikit-learn",
        sample_count=len(buyers),
        metrics=metrics,
        result={
            "executiveVerdict": executive_verdict,
            "summary": {
                "totalClientsAnalyzed": len(buyers),
                "nonBuyersCount": non_buyers_count,
                "silhouetteScore": round(silhouette, 4),
                "inertia": round(inertia, 3),
                "reconstructionMse": round(recon_mse, 4),
                "clustersUsed": int(k),
            },
            "learningCurve": learning_curve,
            "clusters": clusters,
            "clientSegments": client_segments,
            "churnRiskClients": churn_clients[:20],
        },
        weights_summary={
            "architecture": [8, 6, 2, 6, 8],
            "parameterCount": int(param_count),
            "finalLoss": round(final_loss, 5),
        },
    )
