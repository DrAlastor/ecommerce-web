-- Tabla de persistencia y auditoría de ejecuciones de redes neuronales por tenant
CREATE TABLE IF NOT EXISTS ml_model_run (
  id              UUID PRIMARY KEY,
  model_type      VARCHAR(32) NOT NULL CHECK (model_type IN ('DEMAND_MLP', 'CUSTOMER_AE', 'ANOMALY_AE')),
  branch_id       INTEGER NULL,
  status          VARCHAR(32) NOT NULL CHECK (status IN ('READY', 'INSUFFICIENT_DATA')),
  engine          VARCHAR(80) NOT NULL DEFAULT 'PyTorch CPU + scikit-learn',
  reason          TEXT NULL,
  min_required    INTEGER NULL,
  data_from       DATE NULL,
  data_to         DATE NULL,
  sample_count    INTEGER NOT NULL DEFAULT 0,
  metrics_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
  result_json     JSONB NOT NULL DEFAULT '{}'::jsonb,
  weights_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  trained_by      INTEGER NULL,
  trained_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ml_model_run_lookup
  ON ml_model_run (model_type, trained_at DESC);
