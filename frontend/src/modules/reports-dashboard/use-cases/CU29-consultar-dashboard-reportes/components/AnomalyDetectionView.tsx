/**
 * @file AnomalyDetectionView.tsx
 * @caso-de-uso CU29 — Consultar Dashboard (No Supervisado: Detección de Anomalías con Autoencoder)
 * @descripcion Visualiza el error de reconstrucción MSE por venta contra el umbral p95 y detalla
 * las transacciones atípicas con las variables responsables (nunca inventadas).
 */

import React, { useState, useEffect, useCallback } from 'react';
import { ShieldAlert, RefreshCw, AlertCircle, Activity } from 'lucide-react';
import { reportsService } from '../services/reports.service';
import type { AnomalyDetectionResult } from '../types/reports.types';
import { ExecutiveVerdictCard } from './ExecutiveVerdictCard';
import { MlEmptyState } from './MlEmptyState';

interface AnomalyDetectionViewProps {
  refreshKey?: number;
  onTrain?: () => void;
  training?: boolean;
}

export const AnomalyDetectionView: React.FC<AnomalyDetectionViewProps> = ({
  refreshKey = 0,
  onTrain,
  training,
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<AnomalyDetectionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await reportsService.getAnomalyDetection();
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Error al cargar anomalías.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [refreshKey, loadData]);

  if (loading && !data) {
    return (
      <div style={{ padding: '3rem 2rem', textAlign: 'center', backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #EAE6DF' }}>
        <RefreshCw size={26} style={{ color: '#B45309', marginBottom: '0.65rem', animation: 'spin 1s linear infinite' }} />
        <p style={{ margin: 0, color: '#5A524A', fontSize: '0.88rem' }}>Cargando detector de anomalías Autoencoder...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', backgroundColor: '#FEF2F2', borderRadius: '12px', border: '1px solid #FCA5A5', color: '#991B1B' }}>
        <AlertCircle size={22} style={{ marginBottom: '0.5rem' }} />
        <p style={{ margin: '0 0 0.9rem', fontSize: '0.88rem' }}>{error || 'No se pudo consultar el modelo.'}</p>
        <button
          type="button"
          onClick={loadData}
          style={{ padding: '0.4rem 1rem', backgroundColor: '#991B1B', color: '#FFFFFF', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.82rem' }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (data.status === 'NOT_TRAINED' || data.status === 'INSUFFICIENT_DATA') {
    return (
      <MlEmptyState
        status={data.status}
        title={
          data.status === 'INSUFFICIENT_DATA'
            ? 'Ventas insuficientes para detectar anomalías'
            : 'Autoencoder de Anomalías aún no entrenado'
        }
        reason={data.reason}
        onTrain={onTrain}
        training={training}
      />
    );
  }

  const summary = data.summary || { totalSalesAnalyzed: 0, anomaliesDetected: 0, threshold: 0, thresholdPercentile: 95, reconstructionMse: 0 };
  const distribution = data.distribution || [];
  const anomalies = data.anomalies || [];
  const learningCurve = data.learningCurve || [];

  const maxScore = Math.max(...distribution.map((d) => d.score), summary.threshold * 1.2, 0.2);
  const w = 820;
  const h = 215;
  const pl = 48;
  const pr = 22;
  const pt = 20;
  const pb = 30;
  const gw = w - pl - pr;
  const gh = h - pt - pb;
  const barW = Math.max(3, gw / Math.max(1, distribution.length) - 2);
  const gy = (s: number) => pt + gh - (s / (maxScore * 1.1)) * gh;
  const thresholdY = gy(summary.threshold);

  const lw = 340;
  const lh = 135;
  const maxLoss = Math.max(...learningCurve.map((c) => c.loss), 0.1);
  const lpath = learningCurve
    .map((c, i) => {
      const px = 38 + (i / Math.max(1, learningCurve.length - 1)) * (lw - 54);
      const py = 14 + (lh - 38) - (c.loss / (maxLoss * 1.1)) * (lh - 38);
      return `${i === 0 ? 'M' : 'L'} ${px} ${py}`;
    })
    .join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {data.trainedAt && (
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', fontSize: '0.76rem', color: '#736B63', gap: '0.5rem' }}>
          <span>Ventas analizadas: <strong>{summary.totalSalesAnalyzed}</strong> · Período: {data.dataFrom || '—'} a {data.dataTo || '—'}</span>
          <span>Último entrenamiento: {new Date(data.trainedAt).toLocaleString('es-BO')}</span>
        </div>
      )}

      {data.executiveVerdict && (
        <ExecutiveVerdictCard
          verdict={data.executiveVerdict}
          modelTechDetails={
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.65rem', padding: '0.85rem', backgroundColor: '#FFFFFF', borderRadius: '8px', border: '1px solid #EAE6DF' }}>
              <div>
                <div style={{ fontSize: '0.67rem', color: '#736B63', fontWeight: 700 }}>ARQUITECTURA</div>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1C1510' }}>8 → 6 → 2 → 6 → 8</div>
              </div>
              <div>
                <div style={{ fontSize: '0.67rem', color: '#736B63', fontWeight: 700 }}>LOSS ROBUSTO</div>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1D4ED8' }}>RobustScaler + SmoothL1</div>
              </div>
              <div>
                <div style={{ fontSize: '0.67rem', color: '#736B63', fontWeight: 700 }}>UMBRAL P{summary.thresholdPercentile}</div>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#B45309' }}>{summary.threshold.toFixed(4)}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.67rem', color: '#736B63', fontWeight: 700 }}>ANOMALÍAS</div>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#991B1B' }}>{summary.anomaliesDetected}</div>
              </div>
            </div>
          }
        />
      )}

      {/* Gráfico de barras de error de reconstrucción por venta */}
      <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #EAE6DF', padding: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <ShieldAlert size={15} color="#B45309" />
            <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: '#1C1510' }}>
              Error de Reconstrucción MSE por Transacción vs Umbral P{summary.thresholdPercentile}
            </h4>
          </div>
          <span style={{ fontSize: '0.73rem', color: '#B45309', fontWeight: 600 }}>--- Umbral ({summary.threshold.toFixed(4)})</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', minWidth: '580px', height: 'auto' }}>
            {[0, 0.5, 1].map((t) => {
              const val = maxScore * 1.1 * t;
              return (
                <g key={t}>
                  <line x1={pl} y1={gy(val)} x2={w - pr} y2={gy(val)} stroke="#F0ECE6" />
                  <text x={pl - 6} y={gy(val) + 3} textAnchor="end" fontSize={9.5} fill="#736B63">
                    {val.toFixed(2)}
                  </text>
                </g>
              );
            })}
            {distribution.map((d, i) => {
              const bx = pl + (i / Math.max(1, distribution.length)) * gw;
              const by = gy(d.score);
              const bh = Math.max(2, pt + gh - by);
              return (
                <rect
                  key={d.id_venta}
                  x={bx}
                  y={by}
                  width={barW}
                  height={bh}
                  rx={1.5}
                  fill={d.isAnomaly ? '#DC2626' : '#CBD5E1'}
                >
                  <title>{`${d.codigo} (${d.fecha}): Bs. ${d.total} | MSE: ${d.score}`}</title>
                </rect>
              );
            })}
            <line x1={pl} y1={thresholdY} x2={w - pr} y2={thresholdY} stroke="#B45309" strokeWidth={1.8} strokeDasharray="6 4" />
          </svg>
        </div>
      </div>

      {/* Curva de aprendizaje compacta + tabla de transacciones atípicas */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) minmax(360px, 2.2fr)', gap: '1rem' }}>
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #EAE6DF', padding: '1rem' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
            <Activity size={14} color="#1D4ED8" />
            <h5 style={{ margin: 0, fontSize: '0.86rem', fontWeight: 700, color: '#1C1510' }}>Convergencia SmoothL1</h5>
          </div>
          {learningCurve.length > 1 ? (
            <svg viewBox={`0 0 ${lw} ${lh}`} style={{ width: '100%', height: 'auto' }}>
              <path d={lpath} fill="none" stroke="#1D4ED8" strokeWidth={2} />
              <text x={38} y={lh - 6} fontSize={9} fill="#736B63">Época {learningCurve[0]?.epoch}</text>
              <text x={lw - 16} y={lh - 6} textAnchor="end" fontSize={9} fill="#736B63">Época {learningCurve[learningCurve.length - 1]?.epoch}</text>
            </svg>
          ) : (
            <p style={{ fontSize: '0.8rem', color: '#736B63' }}>Sin curva registrada.</p>
          )}
        </div>

        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #EAE6DF', padding: '1rem' }}>
          <h5 style={{ margin: '0 0 0.65rem', fontSize: '0.88rem', fontWeight: 700, color: '#1C1510' }}>
            Ventas Marcadas para Revisión ({anomalies.length})
          </h5>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.79rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #EAE6DF', color: '#736B63', textAlign: 'left' }}>
                  <th style={{ padding: '0.45rem' }}>Factura / Fecha</th>
                  <th style={{ padding: '0.45rem', textAlign: 'right' }}>Total</th>
                  <th style={{ padding: '0.45rem', textAlign: 'right' }}>Score MSE</th>
                  <th style={{ padding: '0.45rem', textAlign: 'center' }}>Severidad</th>
                  <th style={{ padding: '0.45rem' }}>Factores principales</th>
                </tr>
              </thead>
              <tbody>
                {anomalies.map((a) => (
                  <tr key={a.id_venta} style={{ borderBottom: '1px solid #F5F2EC' }}>
                    <td style={{ padding: '0.5rem 0.45rem' }}>
                      <div style={{ fontWeight: 600, color: '#1C1510' }}>{a.codigoFactura}</div>
                      <div style={{ fontSize: '0.72rem', color: '#736B63' }}>{a.fechaVenta} · {a.tipoVenta}</div>
                    </td>
                    <td style={{ padding: '0.5rem 0.45rem', textAlign: 'right', fontWeight: 600 }}>Bs. {a.total.toFixed(2)}</td>
                    <td style={{ padding: '0.5rem 0.45rem', textAlign: 'right', fontWeight: 700, color: '#991B1B' }}>{a.anomalyScore.toFixed(4)}</td>
                    <td style={{ padding: '0.5rem 0.45rem', textAlign: 'center' }}>
                      <span
                        style={{
                          padding: '0.16rem 0.55rem',
                          borderRadius: '999px',
                          fontSize: '0.69rem',
                          fontWeight: 700,
                          backgroundColor: a.severity === 'ALTA' ? '#FEE2E2' : '#FEF3C7',
                          color: a.severity === 'ALTA' ? '#991B1B' : '#92400E',
                        }}
                      >
                        {a.severity}
                      </span>
                    </td>
                    <td style={{ padding: '0.5rem 0.45rem', color: '#5A524A' }}>
                      {(a.reasons || []).join(' · ')}
                    </td>
                  </tr>
                ))}
                {anomalies.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ padding: '1rem', textAlign: 'center', color: '#736B63' }}>
                      Sin anomalías por encima del umbral configurado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
