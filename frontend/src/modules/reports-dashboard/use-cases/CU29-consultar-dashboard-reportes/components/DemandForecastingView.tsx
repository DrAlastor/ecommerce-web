/**
 * @file DemandForecastingView.tsx
 * @caso-de-uso CU29 — Consultar Dashboard (Red Neuronal Supervisada: MLP PyTorch)
 * @descripcion Muestra pronóstico semanal real, curva de pérdida (trainLoss vs valLoss),
 * comparación contra líneas base (Media Móvil / Naïve) y matriz de reabastecimiento real.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  Package,
  RefreshCw,
  Building2,
  TrendingUp,
  Activity,
} from 'lucide-react';
import { reportsService } from '../services/reports.service';
import type { DemandPredictionResult } from '../types/reports.types';
import { ExecutiveVerdictCard } from './ExecutiveVerdictCard';
import { MlEmptyState } from './MlEmptyState';

interface DemandForecastingViewProps {
  branches?: { id_sucursal: number; nombre: string }[];
  refreshKey?: number;
  onTrain?: (branchId?: number) => void;
  training?: boolean;
}

export const DemandForecastingView: React.FC<DemandForecastingViewProps> = ({
  branches = [],
  refreshKey = 0,
  onTrain,
  training,
}) => {
  const [selectedBranchId, setSelectedBranchId] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<DemandPredictionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [urgencyFilter, setUrgencyFilter] = useState<'ALL' | 'CRITICO' | 'RECOMENDADO'>('ALL');

  const loadData = useCallback(async (branchId?: number) => {
    try {
      setLoading(true);
      setError(null);
      const res = await reportsService.getDemandPredictions(branchId);
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Error al cargar el modelo de demanda.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(selectedBranchId);
  }, [selectedBranchId, refreshKey, loadData]);

  const branchSelector = branches.length > 0 && (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', color: '#5A524A' }}>
        <Building2 size={14} />
        <label htmlFor="ml-branch-select" style={{ fontWeight: 600 }}>Alcance:</label>
        <select
          id="ml-branch-select"
          value={selectedBranchId ?? ''}
          onChange={(e) => setSelectedBranchId(e.target.value ? Number(e.target.value) : undefined)}
          style={{
            padding: '0.35rem 0.65rem',
            borderRadius: '6px',
            border: '1px solid #D6CFC7',
            backgroundColor: '#FFFFFF',
            fontSize: '0.8rem',
            color: '#1C1510',
          }}
        >
          <option value="">Todas las sucursales</option>
          {branches.map((b) => (
            <option key={b.id_sucursal} value={b.id_sucursal}>
              {b.nombre}
            </option>
          ))}
        </select>
      </div>
      {data?.trainedAt && (
        <span style={{ fontSize: '0.75rem', color: '#736B63' }}>
          Último entrenamiento: {new Date(data.trainedAt).toLocaleString('es-BO')} · Datos: {data.dataFrom || '—'} a {data.dataTo || '—'}
        </span>
      )}
    </div>
  );

  if (loading && !data) {
    return (
      <div style={{ padding: '3rem 2rem', textAlign: 'center', backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #EAE6DF' }}>
        <RefreshCw size={26} style={{ color: '#1D4ED8', marginBottom: '0.65rem', animation: 'spin 1s linear infinite' }} />
        <p style={{ margin: 0, color: '#5A524A', fontSize: '0.88rem' }}>Cargando último modelo supervisado MLP...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', backgroundColor: '#FEF2F2', borderRadius: '12px', border: '1px solid #FCA5A5', color: '#991B1B' }}>
        <AlertTriangle size={22} style={{ marginBottom: '0.5rem' }} />
        <p style={{ margin: '0 0 0.9rem', fontSize: '0.88rem' }}>{error || 'No se pudo consultar el modelo.'}</p>
        <button
          type="button"
          onClick={() => loadData(selectedBranchId)}
          style={{ padding: '0.4rem 1rem', backgroundColor: '#991B1B', color: '#FFFFFF', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.82rem' }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (data.status === 'NOT_TRAINED' || data.status === 'INSUFFICIENT_DATA') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        {branchSelector}
        <MlEmptyState
          status={data.status}
          title={
            data.status === 'INSUFFICIENT_DATA'
              ? 'Historial insuficiente para entrenar la red MLP'
              : 'Red Neuronal de Demanda aún no entrenada'
          }
          reason={data.reason}
          onTrain={onTrain ? () => onTrain(selectedBranchId) : undefined}
          training={training}
        />
      </div>
    );
  }

  const historicalWeeks = data.historicalWeeks || [];
  const forecastWeeks = data.forecastWeeks || [];
  const learningCurve = data.learningCurve || [];
  const modelMetrics = data.modelMetrics;
  const replenishmentAlerts = data.replenishmentAlerts || [];
  const baselineComparison = modelMetrics?.baselineComparison || [];

  const filteredAlerts = replenishmentAlerts.filter((row) => {
    if (urgencyFilter === 'CRITICO') return row.urgencia === 'CRITICO';
    if (urgencyFilter === 'RECOMENDADO') return row.urgencia === 'CRITICO' || row.urgencia === 'RECOMENDADO';
    return true;
  });

  // Gráfico de serie temporal real + pronóstico
  const allCount = Math.max(2, historicalWeeks.length + forecastWeeks.length);
  const maxUnits = Math.max(
    ...historicalWeeks.map((h) => h.actualUnits),
    ...forecastWeeks.map((f) => f.confidenceUpper),
    5,
  );
  const w = 820;
  const h = 230;
  const pl = 46;
  const pr = 22;
  const pt = 20;
  const pb = 34;
  const gw = w - pl - pr;
  const gh = h - pt - pb;
  const gx = (i: number) => pl + (i / (allCount - 1)) * gw;
  const gy = (v: number) => pt + gh - (v / (maxUnits * 1.15)) * gh;

  const histPath = historicalWeeks
    .map((ptH, i) => `${i === 0 ? 'M' : 'L'} ${gx(i)} ${gy(ptH.actualUnits)}`)
    .join(' ');
  const lastHistIdx = Math.max(0, historicalWeeks.length - 1);
  const lastHistX = gx(lastHistIdx);
  const lastHistY = gy(historicalWeeks[lastHistIdx]?.actualUnits || 0);
  const fcCoords = forecastWeeks.map((f, i) => ({
    x: gx(historicalWeeks.length + i),
    y: gy(f.predictedUnits),
    yUp: gy(f.confidenceUpper),
    yLo: gy(f.confidenceLower),
    label: f.weekLabel,
    val: f.predictedUnits,
  }));
  const fcPath =
    fcCoords.length > 0
      ? `M ${lastHistX} ${lastHistY} ${fcCoords.map((c) => `L ${c.x} ${c.y}`).join(' ')}`
      : '';
  const bandPath =
    fcCoords.length > 0
      ? `M ${lastHistX} ${lastHistY} ${fcCoords.map((c) => `L ${c.x} ${c.yUp}`).join(' ')} ${[...fcCoords]
          .reverse()
          .map((c) => `L ${c.x} ${c.yLo}`)
          .join(' ')} Z`
      : '';

  // Gráfico de curva de pérdida (trainLoss vs valLoss)
  const lw = 380;
  const lh = 165;
  const lpl = 40;
  const lpr = 16;
  const lpt = 16;
  const lpb = 28;
  const lgw = lw - lpl - lpr;
  const lgh = lh - lpt - lpb;
  const maxLoss = Math.max(
    ...learningCurve.map((c) => Math.max(c.trainLoss, c.valLoss)),
    0.1,
  );
  const lgx = (i: number) => lpl + (i / Math.max(1, learningCurve.length - 1)) * lgw;
  const lgy = (v: number) => lpt + lgh - (v / (maxLoss * 1.1)) * lgh;
  const trainLossPath = learningCurve
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${lgx(i)} ${lgy(c.trainLoss)}`)
    .join(' ');
  const valLossPath = learningCurve
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${lgx(i)} ${lgy(c.valLoss)}`)
    .join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {branchSelector}

      {data.executiveVerdict && (
        <ExecutiveVerdictCard
          verdict={data.executiveVerdict}
          modelTechDetails={
            modelMetrics && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem', padding: '0.85rem', backgroundColor: '#FFFFFF', borderRadius: '8px', border: '1px solid #EAE6DF' }}>
                <div>
                  <div style={{ fontSize: '0.67rem', color: '#736B63', fontWeight: 700 }}>ARQUITECTURA</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1C1510' }}>
                    {(modelMetrics.architecture || [9, 16, 8, 1]).join(' → ')}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.67rem', color: '#736B63', fontWeight: 700 }}>MAE / RMSE (VAL)</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1D4ED8' }}>
                    {modelMetrics.mae ?? '—'} / {modelMetrics.rmse}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.67rem', color: '#736B63', fontWeight: 700 }}>R² REAL (HOLD-OUT)</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: modelMetrics.r2Score >= 0.4 ? '#047857' : '#B45309' }}>
                    {modelMetrics.r2Score}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.67rem', color: '#736B63', fontWeight: 700 }}>ÉPOCA ÓPTIMA / MUESTRAS</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1C1510' }}>
                    {modelMetrics.epochsTrained} / {modelMetrics.trainingSamples}+{modelMetrics.validationSamples ?? 0}
                  </div>
                </div>
              </div>
            )
          }
        />
      )}

      {/* Gráfico principal: serie real vs pronóstico 4 semanas */}
      <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #EAE6DF', padding: '1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
            <TrendingUp size={16} color="#1D4ED8" />
            <h4 style={{ margin: 0, fontSize: '0.94rem', color: '#1C1510', fontWeight: 700 }}>
              Demanda Semanal Real vs Pronóstico MLP ({forecastWeeks.length} semanas)
            </h4>
          </div>
          <div style={{ display: 'flex', gap: '0.9rem', fontSize: '0.74rem', color: '#5A524A' }}>
            <span>● Histórico real</span>
            <span style={{ color: '#1D4ED8', fontWeight: 600 }}>● Pronóstico MLP (IC 95%)</span>
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', minWidth: '580px', height: 'auto' }}>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const val = Math.round(maxUnits * 1.15 * t);
              const yPos = gy(val);
              return (
                <g key={t}>
                  <line x1={pl} y1={yPos} x2={w - pr} y2={yPos} stroke="#F0ECE6" strokeWidth={1} />
                  <text x={pl - 8} y={yPos + 4} textAnchor="end" fontSize={10} fill="#736B63">
                    {val}
                  </text>
                </g>
              );
            })}
            {bandPath && <path d={bandPath} fill="rgba(29, 78, 216, 0.14)" />}
            {histPath && <path d={histPath} fill="none" stroke="#1C1510" strokeWidth={2.2} />}
            {fcPath && <path d={fcPath} fill="none" stroke="#1D4ED8" strokeWidth={2.2} strokeDasharray="6 4" />}
            {historicalWeeks.map((ptH, i) => {
              const showLabel = i === 0 || i === historicalWeeks.length - 1 || i % Math.max(1, Math.floor(historicalWeeks.length / 6)) === 0;
              return (
                <g key={`h-${ptH.weekLabel}-${i}`}>
                  <circle cx={gx(i)} cy={gy(ptH.actualUnits)} r={3} fill="#1C1510" />
                  {showLabel && (
                    <text x={gx(i)} y={h - 10} textAnchor="middle" fontSize={9.5} fill="#736B63">
                      {ptH.weekLabel}
                    </text>
                  )}
                </g>
              );
            })}
            {fcCoords.map((c) => (
              <g key={`f-${c.label}`}>
                <circle cx={c.x} cy={c.y} r={3.8} fill="#1D4ED8" />
                <text x={c.x} y={c.y - 9} textAnchor="middle" fontSize={10} fontWeight={700} fill="#1D4ED8">
                  {c.val}
                </text>
                <text x={c.x} y={h - 10} textAnchor="middle" fontSize={9.5} fill="#1D4ED8" fontWeight={600}>
                  {c.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>

      {/* Dos paneles lado a lado: Curva de aprendizaje y Comparativa vs Líneas base */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #EAE6DF', padding: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Activity size={15} color="#047857" />
              <h5 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: '#1C1510' }}>
                Curva de Aprendizaje (MSE Normalizado)
              </h5>
            </div>
            <div style={{ fontSize: '0.7rem', color: '#5A524A', display: 'flex', gap: '0.6rem' }}>
              <span style={{ color: '#047857', fontWeight: 600 }}>— Train</span>
              <span style={{ color: '#B45309', fontWeight: 600 }}>— Val</span>
            </div>
          </div>
          {learningCurve.length > 1 ? (
            <svg viewBox={`0 0 ${lw} ${lh}`} style={{ width: '100%', height: 'auto' }}>
              {[0, 0.5, 1].map((t) => {
                const v = maxLoss * 1.1 * t;
                return (
                  <g key={t}>
                    <line x1={lpl} y1={lgy(v)} x2={lw - lpr} y2={lgy(v)} stroke="#F0ECE6" strokeWidth={1} />
                    <text x={lpl - 6} y={lgy(v) + 3} textAnchor="end" fontSize={9.5} fill="#736B63">
                      {v.toFixed(2)}
                    </text>
                  </g>
                );
              })}
              <path d={trainLossPath} fill="none" stroke="#047857" strokeWidth={2} />
              <path d={valLossPath} fill="none" stroke="#B45309" strokeWidth={2} />
              <text x={lpl} y={lh - 8} fontSize={9} fill="#736B63">Época {learningCurve[0]?.epoch}</text>
              <text x={lw - lpr} y={lh - 8} textAnchor="end" fontSize={9} fill="#736B63">Época {learningCurve[learningCurve.length - 1]?.epoch}</text>
            </svg>
          ) : (
            <p style={{ fontSize: '0.8rem', color: '#736B63' }}>Sin curva registrada.</p>
          )}
        </div>

        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #EAE6DF', padding: '1rem' }}>
          <h5 style={{ margin: '0 0 0.65rem', fontSize: '0.88rem', fontWeight: 700, color: '#1C1510' }}>
            Validación Temporal vs Líneas Base (Grupo20.pdf)
          </h5>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.79rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #EAE6DF', color: '#736B63', textAlign: 'left' }}>
                  <th style={{ padding: '0.45rem' }}>Modelo</th>
                  <th style={{ padding: '0.45rem', textAlign: 'right' }}>MAE</th>
                  <th style={{ padding: '0.45rem', textAlign: 'right' }}>RMSE</th>
                  <th style={{ padding: '0.45rem', textAlign: 'right' }}>R²</th>
                </tr>
              </thead>
              <tbody>
                {baselineComparison.map((row) => {
                  const isWinner = modelMetrics?.winnerModel && row.model.includes(modelMetrics.winnerModel.split(' ')[0]);
                  return (
                    <tr key={row.model} style={{ borderBottom: '1px solid #F5F2EC', backgroundColor: isWinner ? '#ECFDF5' : 'transparent' }}>
                      <td style={{ padding: '0.5rem 0.45rem', fontWeight: isWinner ? 700 : 500, color: '#1C1510' }}>
                        {row.model}
                      </td>
                      <td style={{ padding: '0.5rem 0.45rem', textAlign: 'right' }}>{row.mae}</td>
                      <td style={{ padding: '0.5rem 0.45rem', textAlign: 'right' }}>{row.rmse}</td>
                      <td style={{ padding: '0.5rem 0.45rem', textAlign: 'right' }}>{row.r2}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {modelMetrics?.winnerModel && (
            <p style={{ margin: '0.65rem 0 0', fontSize: '0.75rem', color: '#5A524A' }}>
              Menor error en hold-out temporal: <strong>{modelMetrics.winnerModel}</strong>.
            </p>
          )}
        </div>
      </div>

      {/* Matriz real de reabastecimiento */}
      <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #EAE6DF', padding: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
            <Package size={16} color="#8B5E34" />
            <h4 style={{ margin: 0, fontSize: '0.92rem', color: '#1C1510', fontWeight: 700 }}>
              Matriz de Reabastecimiento por Rotación Real
            </h4>
          </div>
          <div style={{ display: 'flex', gap: '0.35rem' }}>
            {(['ALL', 'CRITICO', 'RECOMENDADO'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setUrgencyFilter(f)}
                style={{
                  padding: '0.3rem 0.65rem',
                  borderRadius: '6px',
                  border: urgencyFilter === f ? '1px solid #1C1510' : '1px solid #EAE6DF',
                  backgroundColor: urgencyFilter === f ? '#1C1510' : '#FFFFFF',
                  color: urgencyFilter === f ? '#FFFFFF' : '#5A524A',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {f === 'ALL' ? 'Todos' : f === 'CRITICO' ? 'Críticos' : 'Críticos + Rec.'}
              </button>
            ))}
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #EAE6DF', color: '#736B63', textAlign: 'left' }}>
                <th style={{ padding: '0.5rem' }}>Producto / SKU</th>
                <th style={{ padding: '0.5rem' }}>Sucursal</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Stock</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Vendidas</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Dem./Día</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Cobertura</th>
                <th style={{ padding: '0.5rem', textAlign: 'center' }}>Urgencia</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Reorden Sug.</th>
              </tr>
            </thead>
            <tbody>
              {filteredAlerts.map((row, idx) => (
                <tr key={`${row.sku}-${row.sucursalNombre}-${idx}`} style={{ borderBottom: '1px solid #F5F2EC' }}>
                  <td style={{ padding: '0.5rem' }}>
                    <div style={{ fontWeight: 600, color: '#1C1510' }}>{row.productoNombre}</div>
                    <div style={{ fontSize: '0.72rem', color: '#736B63' }}>{row.sku}</div>
                  </td>
                  <td style={{ padding: '0.5rem', color: '#5A524A' }}>{row.sucursalNombre}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: 600 }}>{row.stockActual}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right' }}>{row.unidadesVendidasPeriodo ?? '—'}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right' }}>{row.demandaDiariaEstimada}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'right' }}>
                    {row.diasCobertura >= 999 ? 'Sin rotación' : `${row.diasCobertura} días`}
                  </td>
                  <td style={{ padding: '0.5rem', textAlign: 'center' }}>
                    <span
                      style={{
                        padding: '0.18rem 0.55rem',
                        borderRadius: '999px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        backgroundColor:
                          row.urgencia === 'CRITICO'
                            ? '#FEE2E2'
                            : row.urgencia === 'RECOMENDADO'
                              ? '#FEF3C7'
                              : '#ECFDF5',
                        color:
                          row.urgencia === 'CRITICO'
                            ? '#991B1B'
                            : row.urgencia === 'RECOMENDADO'
                              ? '#92400E'
                              : '#065F46',
                      }}
                    >
                      {row.urgencia}
                    </span>
                  </td>
                  <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: 700, color: row.unidadesSugeridasReorden > 0 ? '#1D4ED8' : '#736B63' }}>
                    {row.unidadesSugeridasReorden > 0 ? `+${row.unidadesSugeridasReorden}` : '0'}
                  </td>
                </tr>
              ))}
              {filteredAlerts.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ padding: '1rem', textAlign: 'center', color: '#736B63' }}>
                    No hay artículos en este filtro.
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
