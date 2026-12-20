/**
 * @file RfmSegmentationView.tsx
 * @caso-de-uso CU29 — Consultar Dashboard (No Supervisado: Autoencoder PyTorch + K-Means++)
 * @descripcion Visualiza el espacio latente 2D real aprendido por el Autoencoder (8->6->2->6->8),
 * curva de pérdida MSE, métricas reales Silhouette/Inercia, segmentos dinámicos y clientes en riesgo.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertCircle,
  Copy,
  CheckCircle2,
  RefreshCw,
  Network,
  Users,
  Activity,
} from 'lucide-react';
import { reportsService } from '../services/reports.service';
import type { RfmClusterResult } from '../types/reports.types';
import { ExecutiveVerdictCard } from './ExecutiveVerdictCard';
import { MlEmptyState } from './MlEmptyState';

interface RfmSegmentationViewProps {
  refreshKey?: number;
  onTrain?: () => void;
  training?: boolean;
}

export const RfmSegmentationView: React.FC<RfmSegmentationViewProps> = ({
  refreshKey = 0,
  onTrain,
  training,
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<RfmClusterResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedClusterId, setSelectedClusterId] = useState<number | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await reportsService.getRfmClusters();
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Error al cargar la segmentación.');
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
        <RefreshCw size={26} style={{ color: '#047857', marginBottom: '0.65rem', animation: 'spin 1s linear infinite' }} />
        <p style={{ margin: 0, color: '#5A524A', fontSize: '0.88rem' }}>Cargando embeddings 2D del Autoencoder...</p>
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
            ? 'Compradores reales insuficientes para Autoencoder + K-Means'
            : 'Autoencoder de Segmentación aún no entrenado'
        }
        reason={data.reason}
        onTrain={onTrain}
        training={training}
      />
    );
  }

  const summary = data.summary || { totalClientsAnalyzed: 0, silhouetteScore: 0, inertia: 0 };
  const clusters = data.clusters || [];
  const clientSegments = data.clientSegments || [];
  const churnRiskClients = data.churnRiskClients || [];
  const learningCurve = data.learningCurve || [];

  const formatBs = (val: number) =>
    `Bs. ${Number(val || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const handleCopyContacts = () => {
    const text = churnRiskClients
      .map((c) => `${c.nombreCompleto}\t${c.telefono || 'Sin teléfono'}\t${c.email || 'Sin email'}\t${c.diasSinCompra} días\tBs. ${c.gastoHistorico.toFixed(2)}`)
      .join('\n');
    navigator.clipboard.writeText(`Nombre\tTeléfono\tEmail\tInactividad\tGasto Total\n${text}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  // Escalas reales del espacio latente 2D (z1, z2)
  const xs = clientSegments.map((c) => c.latentX ?? c.recencyDays);
  const ys = clientSegments.map((c) => c.latentY ?? c.monetaryTotal);
  const minX = Math.min(...xs, -1);
  const maxX = Math.max(...xs, 1);
  const minY = Math.min(...ys, -1);
  const maxY = Math.max(...ys, 1);
  const rangeX = maxX - minX || 1;
  const rangeY = maxY - minY || 1;

  const sw = 560;
  const sh = 270;
  const spl = 48;
  const spr = 24;
  const spt = 22;
  const spb = 34;
  const sgw = sw - spl - spr;
  const sgh = sh - spt - spb;
  const sx = (v: number) => spl + ((v - minX) / rangeX) * sgw;
  const sy = (v: number) => spt + sgh - ((v - minY) / rangeY) * sgh;

  const hoveredClient = clientSegments.find((c) => c.id_cliente === hoveredId);

  // Curva de reconstrucción AE
  const lw = 340;
  const lh = 175;
  const maxLoss = Math.max(...learningCurve.map((c) => c.loss), 0.1);
  const lpl = 40;
  const lpr = 16;
  const lpt = 16;
  const lpb = 28;
  const lpath = learningCurve
    .map((c, i) => {
      const px = lpl + (i / Math.max(1, learningCurve.length - 1)) * (lw - lpl - lpr);
      const py = lpt + (lh - lpt - lpb) - (c.loss / (maxLoss * 1.1)) * (lh - lpt - lpb);
      return `${i === 0 ? 'M' : 'L'} ${px} ${py}`;
    })
    .join(' ');

  const visibleSegments =
    selectedClusterId === null
      ? clientSegments
      : clientSegments.filter((c) => c.clusterId === selectedClusterId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {data.trainedAt && (
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', fontSize: '0.76rem', color: '#736B63', gap: '0.5rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <Users size={13} />
            Compradores analizados: <strong>{summary.totalClientsAnalyzed}</strong> · Sin compras excluidos: <strong>{summary.nonBuyersCount ?? 0}</strong>
          </span>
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
                <div style={{ fontSize: '0.67rem', color: '#736B63', fontWeight: 700 }}>SILHOUETTE REAL</div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#047857' }}>{summary.silhouetteScore.toFixed(3)}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.67rem', color: '#736B63', fontWeight: 700 }}>INERCIA K-MEANS++</div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#1C1510' }}>{summary.inertia.toFixed(2)}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.67rem', color: '#736B63', fontWeight: 700 }}>MSE RECONSTRUCCIÓN</div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#1D4ED8' }}>{summary.reconstructionMse?.toFixed(4) ?? '—'}</div>
              </div>
            </div>
          }
        />
      )}

      {/* Tarjetas de segmentos dinámicos */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
        {clusters.map((cl) => {
          const active = selectedClusterId === cl.clusterId;
          return (
            <button
              key={cl.clusterId}
              type="button"
              onClick={() => setSelectedClusterId(active ? null : cl.clusterId)}
              style={{
                textAlign: 'left',
                padding: '0.95rem',
                borderRadius: '10px',
                border: active ? `2px solid ${cl.color}` : '1px solid #EAE6DF',
                backgroundColor: '#FFFFFF',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: cl.color }}>{cl.label}</span>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#1C1510' }}>{cl.percentage}%</span>
              </div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#1C1510', marginBottom: '0.35rem' }}>
                {cl.clientCount} cliente(s)
              </div>
              <div style={{ fontSize: '0.73rem', color: '#5A524A', lineHeight: 1.4 }}>
                Recencia: {cl.centroid.recencyDays} d · Frec.: {cl.centroid.frequencyCount} · Prom.: {formatBs(cl.centroid.monetaryTotal)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Espacio latente 2D + curva MSE del Autoencoder */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #EAE6DF', padding: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
            <Network size={15} color="#047857" />
            <h5 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: '#1C1510' }}>
              Espacio Latente 2D del Autoencoder (z₁, z₂)
            </h5>
          </div>
          <svg viewBox={`0 0 ${sw} ${sh}`} style={{ width: '100%', height: 'auto' }}>
            <rect x={spl} y={spt} width={sgw} height={sgh} fill="#FBF9F5" stroke="#EAE6DF" />
            {visibleSegments.map((c) => {
              const cx = sx(c.latentX ?? c.recencyDays);
              const cy = sy(c.latentY ?? c.monetaryTotal);
              const color = c.clusterColor || '#1D4ED8';
              return (
                <circle
                  key={c.id_cliente}
                  cx={cx}
                  cy={cy}
                  r={hoveredId === c.id_cliente ? 8 : 6}
                  fill={color}
                  fillOpacity={0.85}
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                  onMouseEnter={() => setHoveredId(c.id_cliente)}
                  onMouseLeave={() => setHoveredId(null)}
                  style={{ cursor: 'pointer' }}
                />
              );
            })}
            <text x={spl + sgw / 2} y={sh - 10} textAnchor="middle" fontSize={10} fill="#736B63">
              Dimensión latente z₁ (Encoder PyTorch)
            </text>
            <text x={16} y={spt + sgh / 2} textAnchor="middle" fontSize={10} fill="#736B63" transform={`rotate(-90 16 ${spt + sgh / 2})`}>
              Dimensión latente z₂
            </text>
          </svg>
          {hoveredClient && (
            <div style={{ marginTop: '0.45rem', fontSize: '0.76rem', color: '#1C1510', backgroundColor: '#F7F3EE', padding: '0.45rem 0.7rem', borderRadius: '6px' }}>
              <strong>{hoveredClient.nombreCompleto}</strong> · {hoveredClient.clusterLabel} · {formatBs(hoveredClient.monetaryTotal)} ({hoveredClient.frequencyCount} compras, {hoveredClient.recencyDays} d sin compra)
            </div>
          )}
        </div>

        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #EAE6DF', padding: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
            <Activity size={15} color="#1D4ED8" />
            <h5 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: '#1C1510' }}>
              Pérdida de Reconstrucción (Autoencoder MSE)
            </h5>
          </div>
          {learningCurve.length > 1 ? (
            <svg viewBox={`0 0 ${lw} ${lh}`} style={{ width: '100%', height: 'auto' }}>
              {[0, 0.5, 1].map((t) => {
                const v = maxLoss * 1.1 * t;
                const py = lpt + (lh - lpt - lpb) - t * (lh - lpt - lpb);
                return (
                  <g key={t}>
                    <line x1={lpl} y1={py} x2={lw - lpr} y2={py} stroke="#F0ECE6" />
                    <text x={lpl - 6} y={py + 3} textAnchor="end" fontSize={9.5} fill="#736B63">
                      {v.toFixed(2)}
                    </text>
                  </g>
                );
              })}
              <path d={lpath} fill="none" stroke="#1D4ED8" strokeWidth={2} />
              <text x={lpl} y={lh - 8} fontSize={9} fill="#736B63">Época {learningCurve[0]?.epoch}</text>
              <text x={lw - lpr} y={lh - 8} textAnchor="end" fontSize={9} fill="#736B63">Época {learningCurve[learningCurve.length - 1]?.epoch}</text>
            </svg>
          ) : (
            <p style={{ fontSize: '0.8rem', color: '#736B63' }}>Sin curva registrada.</p>
          )}
        </div>
      </div>

      {/* Tabla de clientes en riesgo */}
      <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #EAE6DF', padding: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.7rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h4 style={{ margin: 0, fontSize: '0.92rem', color: '#1C1510', fontWeight: 700 }}>
            Clientes en Riesgo de Inactividad ({churnRiskClients.length})
          </h4>
          {churnRiskClients.length > 0 && (
            <button
              type="button"
              onClick={handleCopyContacts}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.35rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid #EAE6DF',
                backgroundColor: '#FFFFFF',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                color: '#1C1510',
              }}
            >
              {copied ? <CheckCircle2 size={14} color="#047857" /> : <Copy size={14} />}
              <span>{copied ? 'Copiado' : 'Copiar contactos'}</span>
            </button>
          )}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #EAE6DF', color: '#736B63', textAlign: 'left' }}>
                <th style={{ padding: '0.5rem' }}>Cliente</th>
                <th style={{ padding: '0.5rem' }}>Contacto</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Días sin compra</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Compras</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Gasto histórico</th>
              </tr>
            </thead>
            <tbody>
              {churnRiskClients.map((c) => (
                <tr key={c.id_cliente} style={{ borderBottom: '1px solid #F5F2EC' }}>
                  <td style={{ padding: '0.5rem', fontWeight: 600, color: '#1C1510' }}>{c.nombreCompleto}</td>
                  <td style={{ padding: '0.5rem', color: '#5A524A' }}>{c.email || c.telefono || 'Sin contacto'}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right', color: '#C2410C', fontWeight: 700 }}>{c.diasSinCompra} días</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right' }}>{c.comprasTotales}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: 600 }}>{formatBs(c.gastoHistorico)}</td>
                </tr>
              ))}
              {churnRiskClients.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ padding: '1rem', textAlign: 'center', color: '#736B63' }}>
                    No se detectaron clientes reales en riesgo de abandono.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
