from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _sample_sales(weeks: int = 16):
    base = datetime(2026, 6, 1, 14, 0, tzinfo=timezone.utc)
    sales = []
    for i in range(weeks):
        dt = base + timedelta(days=i * 7)
        units = 10 + (i % 4) * 3 + (i // 4)
        total = units * 150.0
        sales.append(
            {
                "id_venta": i + 1,
                "codigo_factura": f"FAC-{i + 1:03d}",
                "fecha_venta": dt.isoformat(),
                "subtotal": total,
                "descuento": 0.0,
                "total": total,
                "total_units": units,
                "tipo_venta": "digital" if i % 2 == 0 else "presencial",
                "id_cliente": (i % 6) + 1,
                "cliente_nombre": f"Cliente {(i % 6) + 1}",
            }
        )
    # Inyectar 1 venta claramente atípica para probar el autoencoder de anomalías
    sales.append(
        {
            "id_venta": 999,
            "codigo_factura": "FAC-999",
            "fecha_venta": (base + timedelta(days=weeks * 7, hours=11)).isoformat(),
            "subtotal": 25000.0,
            "descuento": 12000.0,
            "total": 13000.0,
            "total_units": 90,
            "tipo_venta": "presencial",
            "id_cliente": 1,
            "cliente_nombre": "Cliente 1",
        }
    )
    return sales


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_demand_mlp_insufficient_data():
    res = client.post(
        "/train/demand",
        json={"tenant_id": "empty", "sales": [], "variant_inventory": []},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "INSUFFICIENT_DATA"


def test_demand_mlp_trains_real_and_is_deterministic():
    payload = {
        "tenant_id": "dressly",
        "sales": _sample_sales(16),
        "variant_inventory": [
            {
                "id_producto_variante": 10,
                "id_producto": 5,
                "producto_nombre": "Chaqueta Cuero",
                "sku": "CH-001",
                "id_sucursal": 1,
                "sucursal_nombre": "Central",
                "stock_actual": 3,
                "stock_minimo": 5,
                "units_sold": 18,
                "span_days": 30,
            }
        ],
        "epochs": 80,
        "seed": 42,
    }
    r1 = client.post("/train/demand", json=payload).json()
    r2 = client.post("/train/demand", json=payload).json()

    assert r1["status"] == "READY"
    assert r1["metrics"]["mae"] == r2["metrics"]["mae"]
    assert r1["metrics"]["r2Score"] == r2["metrics"]["r2Score"]
    assert len(r1["result"]["forecastWeeks"]) == 4
    assert len(r1["metrics"]["baselineComparison"]) == 3
    assert len(r1["result"]["learningCurve"]) > 2
    assert r1["result"]["replenishmentAlerts"][0]["urgencia"] == "CRITICO"


def test_customer_autoencoder_segments_real_buyers():
    customers = [
        {
            "id_cliente": i + 1,
            "nombre_completo": f"Comprador {i + 1}",
            "recency_days": 5 + i * 12,
            "frequency_count": max(1, 10 - i),
            "monetary_total": 3500 - i * 320,
            "avg_ticket": 350 - i * 15,
            "distinct_categories": max(1, 4 - (i // 3)),
            "digital_ratio": 0.8 if i % 2 == 0 else 0.2,
            "total_units": max(1, 15 - i),
            "reservations_count": i % 3,
        }
        for i in range(10)
    ]
    customers.append(
        {
            "id_cliente": 99,
            "nombre_completo": "Sin Compras",
            "frequency_count": 0,
            "monetary_total": 0,
        }
    )

    res = client.post(
        "/train/customers",
        json={"tenant_id": "dressly", "customers": customers, "epochs": 80, "seed": 42},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "READY"
    assert data["result"]["summary"]["totalClientsAnalyzed"] == 10
    assert data["result"]["summary"]["nonBuyersCount"] == 1
    assert -1.0 <= data["metrics"]["silhouetteScore"] <= 1.0
    assert len(data["result"]["learningCurve"]) > 2


def test_anomaly_autoencoder_flags_outlier():
    res = client.post(
        "/train/anomalies",
        json={
            "tenant_id": "dressly",
            "sales": _sample_sales(16),
            "threshold_percentile": 90,
            "epochs": 80,
            "seed": 42,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "READY"
    assert len(data["result"]["anomalies"]) >= 1
    flagged_ids = [a["id_venta"] for a in data["result"]["anomalies"]]
    assert 999 in flagged_ids


def test_service_token_enforced(monkeypatch):
    monkeypatch.setenv("ML_SERVICE_TOKEN", "super-secret-token")
    res_unauth = client.post("/train/demand", json={"tenant_id": "x", "sales": []})
    assert res_unauth.status_code == 401
    res_auth = client.post(
        "/train/demand",
        json={"tenant_id": "x", "sales": []},
        headers={"X-ML-Service-Token": "super-secret-token"},
    )
    assert res_auth.status_code == 200
